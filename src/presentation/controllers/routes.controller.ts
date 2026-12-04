import { Request, Response, NextFunction } from 'express';
import { CreateRouteUseCase } from '../../application/use-cases/routes/create-route.use-case';
import { GetRoutesUseCase } from '../../application/use-cases/routes/get-routes.use-case';
import { GetRouteUseCase } from '../../application/use-cases/routes/get-route.use-case';
import { UpdateRouteUseCase } from '../../application/use-cases/routes/update-route.use-case';
import { DeleteRouteUseCase } from '../../application/use-cases/routes/delete-route.use-case';
import { prisma } from '../../infrastructure/database/prisma';
import { PrismaPlaceRepository } from '../../infrastructure/database/repositories/prisma-place.repository';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../domain/errors/domain.error';
import { extractOptionalUserId, requireAuthenticatedUserId } from '../utils/auth-user';

export class RoutesController {
  constructor(
    private createRouteUseCase: CreateRouteUseCase,
    private getRoutesUseCase: GetRoutesUseCase,
    private getRouteUseCase: GetRouteUseCase,
    private updateRouteUseCase: UpdateRouteUseCase,
    private deleteRouteUseCase: DeleteRouteUseCase,
  ) {}

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = requireAuthenticatedUserId(req);
      const { userId: _ignoredUserId, ...payload } = req.body || {};

      const route = await this.createRouteUseCase.execute(payload, userId);
      res.status(201).json({
        statusCode: 201,
        message: 'Route created successfully',
        data: route,
      });
    } catch (error) {
      next(error);
    }
  }

  async findAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const viewerId = extractOptionalUserId(req);
      const routes = await this.getRoutesUseCase.execute();
      const visibleRoutes = routes.filter(
        (r) => r.visibility !== 'Private' || (viewerId !== undefined && r.userId === viewerId)
      );
      res.status(200).json({
        statusCode: 200,
        message: 'Routes retrieved successfully',
        data: visibleRoutes,
      });
    } catch (error) {
      next(error);
    }
  }

  async findOne(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const viewerId = extractOptionalUserId(req);
      const route = await this.getRouteUseCase.execute(id);
      if (route.visibility === 'Private' && route.userId !== viewerId) {
        throw new ForbiddenError('You do not have permission to view this private route');
      }
      res.status(200).json({
        statusCode: 200,
        message: 'Route retrieved successfully',
        data: route,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      const existing = await this.getRouteUseCase.execute(id);
      if (existing.userId !== userId) {
        throw new ForbiddenError('You can only edit your own routes');
      }
      const { userId: _ignoredUserId, ...payload } = req.body || {};
      const updatedRoute = await this.updateRouteUseCase.execute(id, payload);
      res.status(200).json({
        statusCode: 200,
        message: 'Route updated successfully',
        data: updatedRoute,
      });
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      const existing = await this.getRouteUseCase.execute(id);
      if (existing.userId !== userId) {
        throw new ForbiddenError('You can only delete your own routes');
      }
      await this.deleteRouteUseCase.execute(id);
      res.status(200).json({
        statusCode: 200,
        message: 'Route deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Appends a canonical Place as the next stop in an existing route, keeping RouteStop & JSON synced.
   */
  async addStop(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const routeId = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      const { placeId } = req.body || {};
      if (isNaN(routeId)) throw new BadRequestError('Invalid route ID');
      if (!placeId || typeof placeId !== 'string') {
        throw new BadRequestError('Canonical placeId is required');
      }

      const route = await this.getRouteUseCase.execute(routeId);
      if (route.userId !== userId) {
        throw new ForbiddenError('You can only modify stops on your own routes');
      }
      const placeRepo = new PrismaPlaceRepository(prisma);
      let place = await placeRepo.findById(placeId);
      if (!place && /^\d+$/.test(placeId)) {
        place = await placeRepo.findByLegacySpotId(Number(placeId));
      }
      if (!place) {
        throw new NotFoundError('Place', placeId);
      }

      const currentPlaces = Array.isArray(route.places) ? [...route.places] : [];
      const alreadyExists = currentPlaces.some(
        (p: any) => String(p.placeId || p.spotId) === String(place!.id)
      );

      if (alreadyExists) {
        res.status(200).json({
          statusCode: 200,
          message: 'Place is already included in this route',
          data: route,
        });
        return;
      }

      const nextOrder = currentPlaces.length + 1;
      const dist = nextOrder === 1 ? '0 km' : `${((nextOrder - 1) * 1.8).toFixed(1)} km`;

      currentPlaces.push({
        id: `p-${place.id}-${nextOrder}`,
        placeId: place.id,
        spotId: place.id,
        order: nextOrder,
        name: place.name,
        category: place.category,
        location: place.location || route.location || '',
        distanceFromStart: dist,
        image: place.primaryImage || '',
      });

      const updatedRoute = await this.updateRouteUseCase.execute(routeId, {
        places: currentPlaces,
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Place added to route successfully',
        data: updatedRoute,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Removes a canonical Place from an existing route and re-numbers stop orders.
   */
  async removeStop(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const routeId = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      const placeIdParam = String(req.params.placeId);
      if (isNaN(routeId)) throw new BadRequestError('Invalid route ID');

      const route = await this.getRouteUseCase.execute(routeId);
      if (route.userId !== userId) {
        throw new ForbiddenError('You can only modify stops on your own routes');
      }
      const currentPlaces = Array.isArray(route.places) ? [...route.places] : [];

      const filtered = currentPlaces
        .filter(
          (p: any) =>
            String(p.placeId || '') !== placeIdParam &&
            String(p.spotId || '') !== placeIdParam &&
            String(p.id || '') !== placeIdParam
        )
        .map((p: any, idx: number) => ({
          ...p,
          order: idx + 1,
          distanceFromStart: idx === 0 ? '0 km' : `${(idx * 1.8).toFixed(1)} km`,
        }));

      const updatedRoute = await this.updateRouteUseCase.execute(routeId, {
        places: filtered,
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Place removed from route successfully',
        data: updatedRoute,
      });
    } catch (error) {
      next(error);
    }
  }
}
