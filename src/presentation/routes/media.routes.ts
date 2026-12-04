import { Router } from 'express';
import { MediaController } from '../controllers/media.controller';
import { requireAuth } from '../middleware/auth.middleware';

const mediaController = new MediaController();
const router = Router();

router.use(requireAuth);

router.post('/delete', (req, res, next) => mediaController.deleteMedia(req, res, next));
router.delete('/', (req, res, next) => mediaController.deleteMedia(req, res, next));

export default router;
