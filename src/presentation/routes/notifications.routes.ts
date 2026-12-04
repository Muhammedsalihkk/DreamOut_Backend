import { Router } from 'express';
import { NotificationsController } from '../controllers/notifications.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { validateParams } from '../middleware/validate.middleware';
import { numericIdParamSchema } from '../validators/schemas';

const notificationsController = new NotificationsController();
const router = Router();

router.use(requireAuth);

router.get('/', (req, res, next) => notificationsController.getNotifications(req, res, next));
router.patch('/:id/read', validateParams(numericIdParamSchema), (req, res, next) =>
  notificationsController.markAsRead(req, res, next)
);
router.post('/read-all', (req, res, next) => notificationsController.markAllAsRead(req, res, next));

export default router;

