import { Router } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import { PrismaPlaceRepository } from '../../infrastructure/database/repositories/prisma-place.repository';
import { PrismaDestinationRepository } from '../../infrastructure/database/repositories/prisma-destination.repository';
import { PlaceIdentityService } from '../../application/services/place-identity.service';
import { PlacesController } from '../controllers/places.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { resolvePlaceBodySchema } from '../validators/schemas';

const placeRepo = new PrismaPlaceRepository(prisma);
const destinationRepo = new PrismaDestinationRepository(prisma);
const placeIdentityService = new PlaceIdentityService(placeRepo);
const placesController = new PlacesController(placeRepo, destinationRepo, placeIdentityService);

const router = Router();

router.get('/', (req, res, next) => placesController.list(req, res, next));
router.post('/resolve', requireAuth, validateBody(resolvePlaceBodySchema), (req, res, next) =>
  placesController.resolveCanonical(req, res, next)
);
router.get('/:id', (req, res, next) => placesController.getById(req, res, next));

export default router;
