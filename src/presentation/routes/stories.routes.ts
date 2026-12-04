import { Router } from 'express';
import { StoriesController } from '../controllers/stories.controller';
import { optionalAuth, requireAuth } from '../middleware/auth.middleware';
import { validateParams } from '../middleware/validate.middleware';
import { numericIdParamSchema } from '../validators/schemas';

const storiesController = new StoriesController();
const router = Router();

router.get('/', optionalAuth, (req, res, next) => storiesController.getStories(req, res, next));
router.get('/:id', optionalAuth, validateParams(numericIdParamSchema), (req, res, next) =>
  storiesController.getById(req, res, next)
);
router.post('/', requireAuth, (req, res, next) => storiesController.create(req, res, next));
router.delete('/:id', requireAuth, validateParams(numericIdParamSchema), (req, res, next) =>
  storiesController.remove(req, res, next)
);

export default router;

