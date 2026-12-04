import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../domain/errors/domain.error';
import { requireAuthenticatedUserId } from '../utils/auth-user';

export class CommentsController {

  async findByRoute(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const routeId = Number(req.params.routeId || req.params.id);
      if (isNaN(routeId)) throw new BadRequestError('Invalid route ID');

      const comments = await prisma.comment.findMany({
        where: { routeId },
        include: {
          user: {
            select: { id: true, name: true, avatar: true, email: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Route comments fetched successfully',
        data: comments,
      });
    } catch (error) {
      next(error);
    }
  }

  async findBySpot(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const spotId = Number(req.params.spotId || req.params.id);
      if (isNaN(spotId)) throw new BadRequestError('Invalid spot ID');

      const comments = await prisma.comment.findMany({
        where: { spotId },
        include: {
          user: {
            select: { id: true, name: true, avatar: true, email: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Spot comments fetched successfully',
        data: comments,
      });
    } catch (error) {
      next(error);
    }
  }

  async findByPlace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const placeId = String(req.params.placeId || req.params.id);
      if (!placeId) throw new BadRequestError('Invalid place ID');

      const comments = await prisma.comment.findMany({
        where: { placeId },
        include: {
          user: {
            select: { id: true, name: true, avatar: true, email: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Place comments fetched successfully',
        data: comments,
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { text, routeId, spotId, placeId, parentId } = req.body;
      if (!text || typeof text !== 'string' || text.trim().length === 0) {
        throw new BadRequestError('Comment text is required');
      }

      const userId = requireAuthenticatedUserId(req);

      const comment = await prisma.comment.create({
        data: {
          text: text.trim(),
          userId,
          routeId: routeId ? Number(routeId) : undefined,
          spotId: spotId ? Number(spotId) : undefined,
          placeId: placeId ? String(placeId) : undefined,
          parentId: parentId ? Number(parentId) : undefined,
        },
        include: {
          user: {
            select: { id: true, name: true, avatar: true, email: true },
          },
        },
      });

      // Update comments count on Route if applicable
      if (routeId) {
        await prisma.route.update({
          where: { id: Number(routeId) },
          data: { commentsCount: { increment: 1 } },
        }).catch(() => {});
      }

      res.status(201).json({
        statusCode: 201,
        message: 'Comment posted successfully',
        data: comment,
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleLike(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      if (isNaN(id)) throw new BadRequestError('Invalid comment ID');

      const existing = await prisma.comment.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Comment', id);

      const updated = await prisma.comment.update({
        where: { id },
        data: { likesCount: { increment: 1 } },
        include: {
          user: {
            select: { id: true, name: true, avatar: true, email: true },
          },
        },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Comment liked successfully',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      if (isNaN(id)) throw new BadRequestError('Invalid comment ID');
      const currentUserId = requireAuthenticatedUserId(req);

      const existing = await prisma.comment.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Comment', id);
      if (existing.userId !== currentUserId) {
        throw new ForbiddenError('You can only delete your own comments');
      }

      await prisma.comment.delete({ where: { id } });

      if (existing.routeId) {
        await prisma.route.update({
          where: { id: existing.routeId },
          data: { commentsCount: { decrement: 1 } },
        }).catch(() => {});
      }

      res.status(200).json({
        statusCode: 200,
        message: 'Comment deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}
