import { Router } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import { PrismaDestinationRepository } from '../../infrastructure/database/repositories/prisma-destination.repository';
import { PrismaPlaceRepository } from '../../infrastructure/database/repositories/prisma-place.repository';
import { PlaceIdentityService } from '../../application/services/place-identity.service';
import { DiscoveryOrchestratorService } from '../../application/services/discovery-orchestrator.service';
import { PlaceholderAiDiscoveryProvider } from '../../infrastructure/ai/placeholder-ai-discovery.provider';
import { DiscoveryController } from '../controllers/discovery.controller';
import { optionalAuth } from '../middleware/auth.middleware';
import { validateBody, validateQuery } from '../middleware/validate.middleware';
import { discoveryDiscoverBodySchema, discoverySearchQuerySchema } from '../validators/schemas';

const destinationRepo = new PrismaDestinationRepository(prisma);
const placeRepo = new PrismaPlaceRepository(prisma);
const placeIdentityService = new PlaceIdentityService(placeRepo);
const aiProvider = new PlaceholderAiDiscoveryProvider();
const orchestrator = new DiscoveryOrchestratorService(
  destinationRepo,
  placeRepo,
  placeIdentityService,
  aiProvider
);
const discoveryController = new DiscoveryController(orchestrator);

const router = Router();

router.get('/home', optionalAuth, (req, res, next) => discoveryController.getHome(req, res, next));
router.get('/search', optionalAuth, validateQuery(discoverySearchQuerySchema), (req, res, next) =>
  discoveryController.searchOrDiscover(req, res, next)
);
router.post('/discover', optionalAuth, validateBody(discoveryDiscoverBodySchema), (req, res, next) =>
  discoveryController.searchOrDiscover(req, res, next)
);

export default router;
