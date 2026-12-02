import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import { JwtService } from '../../infrastructure/security/jwt.service';
import { BadRequestError, UnauthorizedError } from '../../domain/errors/domain.error';

export class ConnectionsController {
  private extractOptionalUserId(req: Request): number | null {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = JwtService.verifyToken<{ userId?: number; id?: number }>(token);
        const tokenUserId = decoded?.userId ?? decoded?.id;
        if (tokenUserId) return Number(tokenUserId);
      } catch {
        // Invalid or expired token
      }
    }
    if ((req as any).user?.id) return Number((req as any).user.id);
    if (req.body?.currentUserId) return Number(req.body.currentUserId);
    if (req.query?.currentUserId) return Number(req.query.currentUserId);
    return null;
  }

  private requireUserId(req: Request): number {
    const userId = this.extractOptionalUserId(req);
    if (!userId || isNaN(userId)) {
      throw new UnauthorizedError('Authentication required to manage connections');
    }
    return userId;
  }

  private async getViewerRelationSets(viewerUserId: number | null, userIds: number[]) {
    if (!viewerUserId || userIds.length === 0) {
      return { followingSet: new Set<number>(), followerSet: new Set<number>() };
    }

    const [viewerFollowing, viewerFollowers] = await Promise.all([
      prisma.follow.findMany({
        where: { followerId: viewerUserId, followingId: { in: userIds } },
        select: { followingId: true },
      }),
      prisma.follow.findMany({
        where: { followerId: { in: userIds }, followingId: viewerUserId },
        select: { followerId: true },
      }),
    ]);

    return {
      followingSet: new Set(viewerFollowing.map((f) => f.followingId)),
      followerSet: new Set(viewerFollowers.map((f) => f.followerId)),
    };
  }

  async getFollowers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetUserId = Number(req.params.userId || req.params.id);
      if (isNaN(targetUserId)) throw new BadRequestError('Invalid user ID');

      const viewerUserId = this.extractOptionalUserId(req);

      const follows = await prisma.follow.findMany({
        where: { followingId: targetUserId },
        include: {
          follower: {
            select: {
              id: true,
              name: true,
              avatar: true,
              email: true,
              _count: {
                select: {
                  routes: true,
                  followers: true,
                  following: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const followerIds = follows.map((f) => f.follower.id);
      const { followingSet, followerSet } = await this.getViewerRelationSets(viewerUserId, followerIds);

      const followers = follows.map((f) => ({
        id: String(f.follower.id),
        name: f.follower.name || 'Explorer',
        username: (f.follower.name || 'explorer').toLowerCase().replace(/\s+/g, '_'),
        avatar: f.follower.avatar ?? null,
        isVerified: true,
        routeCount: f.follower._count?.routes ?? 0,
        followersCount: f.follower._count?.followers ?? 0,
        followingCount: f.follower._count?.following ?? 0,
        isFollowing: viewerUserId ? followingSet.has(f.follower.id) : false,
        followsYou: viewerUserId ? followerSet.has(f.follower.id) : targetUserId === viewerUserId,
      }));

      res.status(200).json({
        statusCode: 200,
        message: 'Followers retrieved successfully',
        data: followers,
      });
    } catch (error) {
      next(error);
    }
  }

  async getFollowing(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetUserId = Number(req.params.userId || req.params.id);
      if (isNaN(targetUserId)) throw new BadRequestError('Invalid user ID');

      const viewerUserId = this.extractOptionalUserId(req);

      const follows = await prisma.follow.findMany({
        where: { followerId: targetUserId },
        include: {
          following: {
            select: {
              id: true,
              name: true,
              avatar: true,
              email: true,
              _count: {
                select: {
                  routes: true,
                  followers: true,
                  following: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const followingIds = follows.map((f) => f.following.id);
      const { followingSet, followerSet } = await this.getViewerRelationSets(viewerUserId, followingIds);

      const following = follows.map((f) => ({
        id: String(f.following.id),
        name: f.following.name || 'Explorer',
        username: (f.following.name || 'explorer').toLowerCase().replace(/\s+/g, '_'),
        avatar: f.following.avatar ?? null,
        isVerified: true,
        routeCount: f.following._count?.routes ?? 0,
        followersCount: f.following._count?.followers ?? 0,
        followingCount: f.following._count?.following ?? 0,
        isFollowing: viewerUserId ? followingSet.has(f.following.id) : targetUserId === viewerUserId,
        followsYou: viewerUserId ? followerSet.has(f.following.id) : false,
      }));

      res.status(200).json({
        statusCode: 200,
        message: 'Following retrieved successfully',
        data: following,
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleFollow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetUserId = Number(req.params.targetUserId || req.params.id);
      if (isNaN(targetUserId)) throw new BadRequestError('Invalid user ID');

      const currentUserId = this.requireUserId(req);
      if (currentUserId === targetUserId) {
        throw new BadRequestError('You cannot follow yourself');
      }

      const existing = await prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: currentUserId,
            followingId: targetUserId,
          },
        },
      });

      if (existing) {
        await prisma.follow.delete({ where: { id: existing.id } });
        const targetFollowersCount = await prisma.follow.count({ where: { followingId: targetUserId } });
        res.status(200).json({
          statusCode: 200,
          message: 'Unfollowed successfully',
          data: { isFollowing: false, targetUserId, targetFollowersCount },
        });
      } else {
        await prisma.follow.create({
          data: {
            followerId: currentUserId,
            followingId: targetUserId,
          },
        });

        const [followerUser, targetFollowersCount] = await Promise.all([
          prisma.user.findUnique({
            where: { id: currentUserId },
            select: { name: true },
          }),
          prisma.follow.count({ where: { followingId: targetUserId } }),
        ]);

        await prisma.notification
          .create({
            data: {
              userId: targetUserId,
              actorId: currentUserId,
              type: 'follow',
              category: 'Follows',
              title: 'New Follower',
              message: `${followerUser?.name || 'Someone'} started following you.`,
            },
          })
          .catch(() => {});

        res.status(200).json({
          statusCode: 200,
          message: 'Followed successfully',
          data: { isFollowing: true, targetUserId, targetFollowersCount },
        });
      }
    } catch (error) {
      next(error);
    }
  }

  async removeFollower(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const followerUserId = Number(req.params.followerUserId);
      if (isNaN(followerUserId)) throw new BadRequestError('Invalid follower user ID');

      const currentUserId = this.requireUserId(req);

      await prisma.follow.deleteMany({
        where: {
          followerId: followerUserId,
          followingId: currentUserId,
        },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Follower removed successfully',
        data: { removed: true, followerUserId },
      });
    } catch (error) {
      next(error);
    }
  }

  async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Number(req.params.userId || req.params.id);
      if (isNaN(userId)) throw new BadRequestError('Invalid user ID');

      const viewerUserId = this.extractOptionalUserId(req);

      const [followersCount, followingCount, followRelation] = await Promise.all([
        prisma.follow.count({ where: { followingId: userId } }),
        prisma.follow.count({ where: { followerId: userId } }),
        viewerUserId && viewerUserId !== userId
          ? prisma.follow.findUnique({
              where: {
                followerId_followingId: {
                  followerId: viewerUserId,
                  followingId: userId,
                },
              },
            })
          : Promise.resolve(null),
      ]);

      res.status(200).json({
        statusCode: 200,
        message: 'Connection stats retrieved successfully',
        data: {
          followersCount,
          followingCount,
          isFollowing: !!followRelation,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}
