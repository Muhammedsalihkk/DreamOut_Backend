import { Request, Response, NextFunction } from 'express';
import { DiscoveryOrchestratorService } from '../../application/services/discovery-orchestrator.service';
import { BadRequestError } from '../../domain/errors/domain.error';
import { extractOptionalUserId } from '../utils/auth-user';

export class DiscoveryController {
  constructor(private orchestrator: DiscoveryOrchestratorService) {}

  async getHome(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = extractOptionalUserId(req);
      const home = await this.orchestrator.getDiscoveryHome(userId);
      res.status(200).json({
        statusCode: 200,
        message: 'Discovery home retrieved successfully',
        data: home,
      });
    } catch (error) {
      next(error);
    }
  }

  async searchOrDiscover(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = String(req.query.q || req.body?.query || req.body?.q || '').trim();
      if (!query) {
        throw new BadRequestError('Destination search query is required');
      }
      const userId = extractOptionalUserId(req);
      const result = await this.orchestrator.discoverDestination({ query, userId });

      res.status(200).json({
        statusCode: 200,
        message: 'Destination discovery processed',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
