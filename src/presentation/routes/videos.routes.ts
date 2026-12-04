import { Router } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import { PrismaPlaceRepository } from '../../infrastructure/database/repositories/prisma-place.repository';
import { PlaceholderAiDiscoveryProvider } from '../../infrastructure/ai/placeholder-ai-discovery.provider';
import { VideosController } from '../controllers/videos.controller';

const placeRepo = new PrismaPlaceRepository(prisma);
const aiProvider = new PlaceholderAiDiscoveryProvider();
const videosController = new VideosController(placeRepo, aiProvider);

const router = Router();

router.get('/place/:placeId', (req, res, next) => videosController.getByPlace(req, res, next));

export default router;
