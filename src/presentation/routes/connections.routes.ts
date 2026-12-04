import { Router } from 'express';
import { ConnectionsController } from '../controllers/connections.controller';
import { optionalAuth, requireAuth } from '../middleware/auth.middleware';

const connectionsController = new ConnectionsController();
const router = Router();

router.get('/followers/:userId', optionalAuth, (req, res, next) =>
  connectionsController.getFollowers(req, res, next)
);
router.get('/following/:userId', optionalAuth, (req, res, next) =>
  connectionsController.getFollowing(req, res, next)
);
router.post('/follow/:targetUserId', requireAuth, (req, res, next) =>
  connectionsController.toggleFollow(req, res, next)
);
router.delete('/followers/:followerUserId', requireAuth, (req, res, next) =>
  connectionsController.removeFollower(req, res, next)
);
router.get('/stats/:userId', optionalAuth, (req, res, next) =>
  connectionsController.getStats(req, res, next)
);

export default router;

