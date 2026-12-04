import { Request, Response, NextFunction } from 'express';
import { IPlaceRepository } from '../../domain/repositories/place.repository';
import { IAiDiscoveryProvider } from '../../application/ports/ai-discovery-provider.port';
import { NotFoundError } from '../../domain/errors/domain.error';

export class VideosController {
  constructor(
    private placeRepo: IPlaceRepository,
    private aiDiscoveryProvider: IAiDiscoveryProvider
  ) {}

  async getByPlace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const placeIdParam = String(req.params.placeId);
      let place = await this.placeRepo.findById(placeIdParam);

      if (!place && /^\d+$/.test(placeIdParam)) {
        place = await this.placeRepo.findByLegacySpotId(Number(placeIdParam));
      }

      if (!place) {
        throw new NotFoundError('Place', placeIdParam);
      }

      const videos = await this.placeRepo.findVideosByPlaceId(place.id);

      res.status(200).json({
        statusCode: 200,
        message: 'Place videos retrieved successfully',
        data: {
          placeId: place.id,
          instagramReels: videos.filter((v) => v.platform === 'instagram_reel'),
          youtubeShorts: videos.filter((v) => v.platform === 'youtube_short'),
          youtubeVideos: videos.filter((v) => v.platform === 'youtube_video'),
          aiIntegrationStatus: this.aiDiscoveryProvider.isConfigured()
            ? 'READY'
            : 'NOT_INTEGRATED',
        },
      });
    } catch (error) {
      next(error);
    }
  }
}
