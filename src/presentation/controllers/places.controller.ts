import { Request, Response, NextFunction } from 'express';
import { IPlaceRepository } from '../../domain/repositories/place.repository';
import { IDestinationRepository } from '../../domain/repositories/destination.repository';
import {
  PlaceIdentityService,
  normalizePlaceText,
  slugifyDestination,
} from '../../application/services/place-identity.service';
import { BadRequestError, NotFoundError } from '../../domain/errors/domain.error';

export class PlacesController {
  constructor(
    private placeRepo: IPlaceRepository,
    private destinationRepo: IDestinationRepository,
    private placeIdentityService: PlaceIdentityService
  ) {}

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = req.query.q ? String(req.query.q) : undefined;
      const destinationId = req.query.destinationId ? String(req.query.destinationId) : undefined;
      const category = req.query.category ? String(req.query.category) : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 50;

      const places = await this.placeRepo.searchPlaces({
        query,
        destinationId,
        category,
        limit: isNaN(limit) ? 50 : limit,
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Places retrieved successfully',
        data: places,
      });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const idParam = String(req.params.id);
      let place = await this.placeRepo.findById(idParam);

      // Backward compatibility: if numeric legacy Spot ID is passed, resolve via legacySpotId
      if (!place && /^\d+$/.test(idParam)) {
        place = await this.placeRepo.findByLegacySpotId(Number(idParam));
      }

      if (!place) {
        throw new NotFoundError('Place', idParam);
      }

      const [videos, routesContaining, destinationPlaces] = await Promise.all([
        this.placeRepo.findVideosByPlaceId(place.id),
        this.placeRepo.findRoutesUsingPlace(place.id),
        place.destinationId
          ? this.placeRepo.findByDestinationId(place.destinationId)
          : this.placeRepo.searchPlaces({ limit: 6 }),
      ]);

      const nearbyPlaces = destinationPlaces
        .filter((p) => p.id !== place!.id)
        .slice(0, 6);

      const groupedVideos = {
        instagramReels: videos.filter((v) => v.platform === 'instagram_reel'),
        youtubeShorts: videos.filter((v) => v.platform === 'youtube_short'),
        youtubeVideos: videos.filter((v) => v.platform === 'youtube_video'),
      };

      res.status(200).json({
        statusCode: 200,
        message: 'Place details retrieved successfully',
        data: {
          ...place,
          videos: groupedVideos,
          routesContaining,
          nearbyPlaces,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Resolves a place candidate (from map search/tap or discovery) into a canonical DreamOut Place ID.
   */
  async resolveCanonical(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const {
        name,
        category,
        description,
        shortSummary,
        location,
        latitude,
        longitude,
        primaryImage,
        images,
        destinationName,
        externalRef,
      } = req.body || {};

      if (!name || typeof name !== 'string' || !name.trim()) {
        throw new BadRequestError('Place name is required');
      }

      let destinationId: string | null = null;
      let destinationSlug: string | null = null;

      const derivedDestName =
        (typeof destinationName === 'string' && destinationName.trim()) ||
        (typeof location === 'string' &&
          location
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean)[0]) ||
        null;

      if (derivedDestName) {
        const slug = slugifyDestination(derivedDestName);
        const normalizedName = normalizePlaceText(derivedDestName);
        if (slug && normalizedName) {
          const dest = await this.destinationRepo.findByNormalizedName(normalizedName);
          if (dest) {
            destinationId = dest.id;
            destinationSlug = dest.slug;
          }
        }
      }

      const place = await this.placeIdentityService.resolveOrCreatePlace({
        name: name.trim(),
        category: typeof category === 'string' && category.trim() ? category.trim() : 'Attraction',
        description: description ?? null,
        shortSummary: shortSummary ?? null,
        location: location ?? null,
        latitude: latitude !== undefined && latitude !== null ? Number(latitude) : null,
        longitude: longitude !== undefined && longitude !== null ? Number(longitude) : null,
        primaryImage: primaryImage ?? null,
        images: Array.isArray(images) ? images : undefined,
        destinationId,
        destinationSlug,
        externalRef: externalRef?.provider && externalRef?.externalId ? externalRef : undefined,
      });

      res.status(200).json({
        statusCode: 200,
        message: 'Place identity resolved successfully',
        data: place,
      });
    } catch (error) {
      next(error);
    }
  }
}
