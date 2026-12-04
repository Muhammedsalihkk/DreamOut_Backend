import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../domain/errors/domain.error';
import { requireAuthenticatedUserId } from '../utils/auth-user';

export class NotificationsController {
  private extractUserId(req: Request): number {
    return requireAuthenticatedUserId(req);
  }

  async getNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = this.extractUserId(req);
      const category = req.query.category as string | undefined;

      const whereClause: any = { userId };
      if (category && category !== 'All') {
        whereClause.category = category;
      }

      const notifications = await prisma.notification.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Notifications retrieved successfully',
        data: notifications,
      });
    } catch (error) {
      next(error);
    }
  }

  async markAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      if (isNaN(id)) throw new BadRequestError('Invalid notification ID');
      const userId = this.extractUserId(req);

      const existing = await prisma.notification.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Notification', id);
      if (existing.userId !== userId) {
        throw new ForbiddenError('You can only update your own notifications');
      }

      const updated = await prisma.notification.update({
        where: { id },
        data: { isRead: true },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Notification marked as read',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async markAllAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = this.extractUserId(req);

      await prisma.notification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true },
      });

      res.status(200).json({
        statusCode: 200,
        message: 'All notifications marked as read',
      });
    } catch (error) {
      next(error);
    }
  }
}

