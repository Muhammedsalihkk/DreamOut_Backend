import { Request, Response, NextFunction } from 'express';
import { StartJourneyUseCase } from '../../application/use-cases/journeys/start-journey.use-case';
import { UpdateJourneyProgressUseCase } from '../../application/use-cases/journeys/update-journey-progress.use-case';
import { AddJourneyMomentUseCase } from '../../application/use-cases/journeys/add-journey-moment.use-case';
import { CompleteJourneyUseCase } from '../../application/use-cases/journeys/complete-journey.use-case';
import { GetJourneyUseCase } from '../../application/use-cases/journeys/get-journey.use-case';
import { GetUserJourneysUseCase } from '../../application/use-cases/journeys/get-user-journeys.use-case';
import { ForbiddenError } from '../../domain/errors/domain.error';
import { requireAuthenticatedUserId } from '../utils/auth-user';

export class JourneysController {
  constructor(
    private startJourneyUseCase: StartJourneyUseCase,
    private updateJourneyProgressUseCase: UpdateJourneyProgressUseCase,
    private addJourneyMomentUseCase: AddJourneyMomentUseCase,
    private completeJourneyUseCase: CompleteJourneyUseCase,
    private getJourneyUseCase: GetJourneyUseCase,
    private getUserJourneysUseCase: GetUserJourneysUseCase,
  ) {}

  private async ensureJourneyOwner(journeyId: number, userId: number) {
    const journey = await this.getJourneyUseCase.execute(journeyId);
    if (journey.userId !== userId) {
      throw new ForbiddenError('You can only access or modify your own journeys');
    }
    return journey;
  }

  async start(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = requireAuthenticatedUserId(req);
      const routeId = Number(req.body.routeId);
      const journey = await this.startJourneyUseCase.execute(userId, routeId);
      res.status(201).json({
        statusCode: 201,
        message: 'Journey started or resumed successfully',
        data: journey,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateProgress(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      await this.ensureJourneyOwner(id, userId);

      const { currentSpotIndex, exploredSpots } = req.body;
      const journey = await this.updateJourneyProgressUseCase.execute(id, {
        currentSpotIndex: Number(currentSpotIndex ?? 0),
        exploredSpots: exploredSpots ?? [],
      });
      res.status(200).json({
        statusCode: 200,
        message: 'Journey progress updated successfully',
        data: journey,
      });
    } catch (error) {
      next(error);
    }
  }

  async addMoment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      await this.ensureJourneyOwner(id, userId);

      const { spotId, spotName, type, mediaUrl, caption, visibility } = req.body;
      const moment = await this.addJourneyMomentUseCase.execute(id, {
        spotId: spotId ? String(spotId) : undefined,
        spotName: spotName ? String(spotName) : undefined,
        type: type || 'photo',
        mediaUrl: mediaUrl || null,
        caption: caption || null,
        visibility: visibility || 'public',
      });
      res.status(201).json({
        statusCode: 201,
        message: 'Journey moment recorded successfully',
        data: moment,
      });
    } catch (error) {
      next(error);
    }
  }

  async complete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      await this.ensureJourneyOwner(id, userId);

      const { totalDuration } = req.body;
      const journey = await this.completeJourneyUseCase.execute(id, {
        totalDuration: totalDuration ? String(totalDuration) : undefined,
      });
      res.status(200).json({
        statusCode: 200,
        message: 'Journey completed successfully',
        data: journey,
      });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const userId = requireAuthenticatedUserId(req);
      const journey = await this.ensureJourneyOwner(id, userId);
      res.status(200).json({
        statusCode: 200,
        message: 'Journey retrieved successfully',
        data: journey,
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserJourneys(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = requireAuthenticatedUserId(req);
      const journeys = await this.getUserJourneysUseCase.execute(userId);
      res.status(200).json({
        statusCode: 200,
        message: 'User journeys retrieved successfully',
        data: journeys,
      });
    } catch (error) {
      next(error);
    }
  }
}
