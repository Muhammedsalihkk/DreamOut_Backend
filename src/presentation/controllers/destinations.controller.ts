import { Request, Response, NextFunction } from 'express';
import { IDestinationRepository } from '../../domain/repositories/destination.repository';
import { IPlaceRepository } from '../../domain/repositories/place.repository';
import { NotFoundError } from '../../domain/errors/domain.error';
import { extractOptionalUserId } from '../utils/auth-user';

export class DestinationsController {
  constructor(
    private destinationRepo: IDestinationRepository,
    private placeRepo: IPlaceRepository
  ) {}

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = req.query.q ? String(req.query.q) : '';
      const destinations = q
        ? await this.destinationRepo.searchDestinations(q, 20)
        : await this.destinationRepo.findPopular(20);

      res.status(200).json({
        statusCode: 200,
        message: 'Destinations retrieved successfully',
        data: destinations,
      });
    } catch (error) {
      next(error);
    }
  }

  async suggest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = String(req.query.q || '').trim();
      const userId = extractOptionalUserId(req);

      const [destinations, places, recentSearches] = await Promise.all([
        this.destinationRepo.searchDestinations(q, 8),
        q ? this.placeRepo.searchPlaces({ query: q, limit: 8 }) : Promise.resolve([]),
        this.destinationRepo.findRecentSearches(userId, 6),
      ]);

      res.status(200).json({
        statusCode: 200,
        message: 'Suggestions retrieved successfully',
        data: {
          destinations,
          places,
          recentSearches,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getBySlugOrId(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const slugOrId = String(req.params.slugOrId);
      const destination = await this.destinationRepo.findBySlugOrId(slugOrId);
      if (!destination) {
        throw new NotFoundError('Destination', slugOrId);
      }

      const [byDest, byLocation] = await Promise.all([
        this.placeRepo.findByDestinationId(destination.id),
        this.placeRepo.searchPlaces({ query: destination.name, limit: 50 }),
      ]);

      const mergedMap = new Map<string, any>();
      for (const p of [...byDest, ...byLocation]) {
        mergedMap.set(p.id, p);
      }

      res.status(200).json({
        statusCode: 200,
        message: 'Destination retrieved successfully',
        data: {
          destination,
          places: Array.from(mergedMap.values()),
        },
      });
    } catch (error) {
      next(error);
    }
  }
}
