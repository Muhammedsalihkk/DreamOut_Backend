import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import { BadRequestError, NotFoundError } from '../../domain/errors/domain.error';
import { requireAuthenticatedUserId } from '../utils/auth-user';

export class SavedController {
  private extractUserId(req: Request): number {
    return requireAuthenticatedUserId(req);
  }

  async getUserSaved(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = this.extractUserId(req);

      const savedItems = await prisma.savedItem.findMany({
        where: { userId },
        include: {
          route: {
            include: {
              user: {
                select: { id: true, name: true, avatar: true, email: true },
              },
            },
          },
          spot: {
            include: {
              user: {
                select: { id: true, name: true, avatar: true, email: true },
              },
            },
          },
          place: {
            include: {
              destination: {
                select: { id: true, name: true, slug: true },
              },
            },
          },
          destination: {
            include: {
              _count: {
                select: { places: true },
              },
            },
          },
          moment: {
            include: {
              user: {
                select: { id: true, name: true, avatar: true, email: true },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const routes = savedItems.filter((i) => i.route).map((i) => i.route);
      const legacySpots = savedItems.filter((i) => i.spot && !i.place).map((i) => i.spot);
      const canonicalPlaces = savedItems.filter((i) => i.place).map((i) => i.place);
      const destinations = savedItems
        .filter((i) => i.destination)
        .map((i) => ({
          ...i.destination!,
          placesCount: i.destination!._count?.places ?? 0,
        }));
      const moments = savedItems.filter((i) => i.moment).map((i) => i.moment);

      const savedPlaceIds = Array.from(
        new Set([
          ...canonicalPlaces.map((p: any) => String(p.id)),
          ...legacySpots.map((s: any) => String(s.id)),
        ])
      );

      const savedDestinationIds = destinations.map((d: any) => String(d.id));

      res.status(200).json({
        statusCode: 200,
        message: 'Saved items retrieved successfully',
        data: {
          routes,
          places: canonicalPlaces,
          spots: legacySpots,
          destinations,
          moments,
          savedRouteIds: routes.map((r: any) => String(r.id)),
          savedPlaceIds,
          savedSpotIds: savedPlaceIds,
          savedDestinationIds,
          savedMomentIds: moments.map((m: any) => String(m.id)),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleRoute(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const routeId = Number(req.params.id);
      if (isNaN(routeId)) throw new BadRequestError('Invalid route ID');
      const userId = this.extractUserId(req);

      const existing = await prisma.savedItem.findFirst({
        where: { userId, routeId },
      });

      if (existing) {
        await prisma.savedItem.delete({ where: { id: existing.id } });
        res.status(200).json({
          statusCode: 200,
          message: 'Route removed from saved',
          data: { isSaved: false, routeId },
        });
      } else {
        await prisma.savedItem.create({
          data: { userId, routeId },
        });
        res.status(200).json({
          statusCode: 200,
          message: 'Route saved successfully',
          data: { isSaved: true, routeId },
        });
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle saved status for canonical Place (CUID) or legacy Spot ID
   */
  async togglePlace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const idParam = String(req.params.id);
      if (!idParam) throw new BadRequestError('Invalid place ID');
      const userId = this.extractUserId(req);

      let place = await prisma.place.findUnique({ where: { id: idParam } });
      if (!place && /^\d+$/.test(idParam)) {
        place = await prisma.place.findUnique({ where: { legacySpotId: Number(idParam) } });
      }

      if (place) {
        const existing = await prisma.savedItem.findFirst({
          where: { userId, placeId: place.id },
        });

        if (existing) {
          await prisma.savedItem.delete({ where: { id: existing.id } });
          await prisma.place
            .update({
              where: { id: place.id },
              data: { saveCount: { decrement: place.saveCount > 0 ? 1 : 0 } },
            })
            .catch(() => {});

          res.status(200).json({
            statusCode: 200,
            message: 'Place removed from saved',
            data: { isSaved: false, placeId: place.id },
          });
        } else {
          await prisma.savedItem.create({
            data: { userId, placeId: place.id },
          });
          await prisma.place
            .update({
              where: { id: place.id },
              data: { saveCount: { increment: 1 } },
            })
            .catch(() => {});

          res.status(200).json({
            statusCode: 200,
            message: 'Place saved successfully',
            data: { isSaved: true, placeId: place.id },
          });
        }
        return;
      }

      // Legacy Spot fallback if numeric ID was not yet migrated
      if (/^\d+$/.test(idParam)) {
        const spotId = Number(idParam);
        const spotExists = await prisma.spot.findUnique({ where: { id: spotId } });
        if (!spotExists) throw new NotFoundError('Place', idParam);

        const existing = await prisma.savedItem.findFirst({
          where: { userId, spotId },
        });

        if (existing) {
          await prisma.savedItem.delete({ where: { id: existing.id } });
          res.status(200).json({
            statusCode: 200,
            message: 'Place removed from saved',
            data: { isSaved: false, placeId: idParam },
          });
        } else {
          await prisma.savedItem.create({
            data: { userId, spotId },
          });
          res.status(200).json({
            statusCode: 200,
            message: 'Place saved successfully',
            data: { isSaved: true, placeId: idParam },
          });
        }
        return;
      }

      throw new NotFoundError('Place', idParam);
    } catch (error) {
      next(error);
    }
  }

  async toggleSpot(req: Request, res: Response, next: NextFunction): Promise<void> {
    return this.togglePlace(req, res, next);
  }

  async toggleDestination(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const idOrSlug = String(req.params.id || '').trim();
      if (!idOrSlug) throw new BadRequestError('Invalid destination ID');
      const userId = this.extractUserId(req);

      const destination = await prisma.destination.findFirst({
        where: {
          OR: [{ id: idOrSlug }, { slug: idOrSlug.toLowerCase() }],
        },
      });
      if (!destination) throw new NotFoundError('Destination', idOrSlug);

      const existing = await prisma.savedItem.findFirst({
        where: { userId, destinationId: destination.id },
      });

      if (existing) {
        await prisma.savedItem.delete({ where: { id: existing.id } });
        res.status(200).json({
          statusCode: 200,
          message: 'Destination removed from saved',
          data: { isSaved: false, destinationId: destination.id },
        });
      } else {
        await prisma.savedItem.create({
          data: { userId, destinationId: destination.id },
        });
        res.status(200).json({
          statusCode: 200,
          message: 'Destination saved successfully',
          data: { isSaved: true, destinationId: destination.id },
        });
      }
    } catch (error) {
      next(error);
    }
  }

  async toggleMoment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const momentId = Number(req.params.id);
      if (isNaN(momentId)) throw new BadRequestError('Invalid moment ID');
      const userId = this.extractUserId(req);

      const existing = await prisma.savedItem.findFirst({
        where: { userId, momentId },
      });

      if (existing) {
        await prisma.savedItem.delete({ where: { id: existing.id } });
        res.status(200).json({
          statusCode: 200,
          message: 'Moment removed from saved',
          data: { isSaved: false, momentId },
        });
      } else {
        await prisma.savedItem.create({
          data: { userId, momentId },
        });
        res.status(200).json({
          statusCode: 200,
          message: 'Moment saved successfully',
          data: { isSaved: true, momentId },
        });
      }
    } catch (error) {
      next(error);
    }
  }
}
