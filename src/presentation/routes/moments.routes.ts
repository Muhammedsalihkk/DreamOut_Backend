import { Router } from 'express';
import { MomentsController } from '../controllers/moments.controller';
import { optionalAuth, requireAuth } from '../middleware/auth.middleware';
import { validateParams } from '../middleware/validate.middleware';
import { numericIdParamSchema } from '../validators/schemas';

const momentsController = new MomentsController();
const router = Router();

router.get('/', optionalAuth, (req, res, next) => momentsController.getMoments(req, res, next));
router.get('/:id', optionalAuth, validateParams(numericIdParamSchema), (req, res, next) =>
  momentsController.getById(req, res, next)
);
router.post('/', requireAuth, (req, res, next) => momentsController.create(req, res, next));
router.post('/:id/like', requireAuth, validateParams(numericIdParamSchema), (req, res, next) =>
  momentsController.like(req, res, next)
);
router.delete('/:id', requireAuth, validateParams(numericIdParamSchema), (req, res, next) =>
  momentsController.remove(req, res, next)
);

export default router;

