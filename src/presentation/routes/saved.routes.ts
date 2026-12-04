import { Router } from 'express';
import { SavedController } from '../controllers/saved.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { validateParams } from '../middleware/validate.middleware';
import { savedNumericParamSchema, savedSlugOrIdParamSchema } from '../validators/schemas';

const savedController = new SavedController();
const router = Router();

router.use(requireAuth);

router.get('/', (req, res, next) => savedController.getUserSaved(req, res, next));
router.post('/route/:id', validateParams(savedNumericParamSchema), (req, res, next) =>
  savedController.toggleRoute(req, res, next)
);
router.post('/place/:id', validateParams(savedSlugOrIdParamSchema), (req, res, next) =>
  savedController.togglePlace(req, res, next)
);
router.post('/destination/:id', validateParams(savedSlugOrIdParamSchema), (req, res, next) =>
  savedController.toggleDestination(req, res, next)
);
router.post('/spot/:id', validateParams(savedSlugOrIdParamSchema), (req, res, next) =>
  savedController.toggleSpot(req, res, next)
);
router.post('/moment/:id', validateParams(savedNumericParamSchema), (req, res, next) =>
  savedController.toggleMoment(req, res, next)
);

export default router;
