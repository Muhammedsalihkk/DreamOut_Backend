import { Router } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import { PrismaDestinationRepository } from '../../infrastructure/database/repositories/prisma-destination.repository';
import { PrismaPlaceRepository } from '../../infrastructure/database/repositories/prisma-place.repository';
import { DestinationsController } from '../controllers/destinations.controller';
import { optionalAuth } from '../middleware/auth.middleware';
import { validateQuery } from '../middleware/validate.middleware';
import { destinationSuggestQuerySchema } from '../validators/schemas';

const destinationRepo = new PrismaDestinationRepository(prisma);
const placeRepo = new PrismaPlaceRepository(prisma);
const destinationsController = new DestinationsController(destinationRepo, placeRepo);

const router = Router();

router.get('/', (req, res, next) => destinationsController.list(req, res, next));
router.get('/suggest', optionalAuth, validateQuery(destinationSuggestQuerySchema), (req, res, next) =>
  destinationsController.suggest(req, res, next)
);
router.get('/:slugOrId', (req, res, next) => destinationsController.getBySlugOrId(req, res, next));

export default router;
