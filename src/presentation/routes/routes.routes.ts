import { Router } from 'express';
import { prisma } from '../../infrastructure/database/prisma';
import { PrismaRouteRepository } from '../../infrastructure/database/repositories/prisma-route.repository';
import { CreateRouteUseCase } from '../../application/use-cases/routes/create-route.use-case';
import { GetRoutesUseCase } from '../../application/use-cases/routes/get-routes.use-case';
import { GetRouteUseCase } from '../../application/use-cases/routes/get-route.use-case';
import { UpdateRouteUseCase } from '../../application/use-cases/routes/update-route.use-case';
import { DeleteRouteUseCase } from '../../application/use-cases/routes/delete-route.use-case';
import { RoutesController } from '../controllers/routes.controller';
import { CommentsController } from '../controllers/comments.controller';
import { validateCreateRoute, validateUpdateRoute } from '../validators/route.validator';
import { optionalAuth, requireAuth } from '../middleware/auth.middleware';
import { validateBody, validateParams, validateRequest } from '../middleware/validate.middleware';
import {
  addRouteStopBodySchema,
  createCommentBodySchema,
  numericIdParamSchema,
  removeRouteStopParamsSchema,
} from '../validators/schemas';

const routeRepository = new PrismaRouteRepository(prisma);
const createRouteUseCase = new CreateRouteUseCase(routeRepository);
const getRoutesUseCase = new GetRoutesUseCase(routeRepository);
const getRouteUseCase = new GetRouteUseCase(routeRepository);
const updateRouteUseCase = new UpdateRouteUseCase(routeRepository);
const deleteRouteUseCase = new DeleteRouteUseCase(routeRepository);

const routesController = new RoutesController(
  createRouteUseCase,
  getRoutesUseCase,
  getRouteUseCase,
  updateRouteUseCase,
  deleteRouteUseCase,
);
const commentsController = new CommentsController();

const router = Router();

router.post('/', requireAuth, validateCreateRoute, (req, res, next) => routesController.create(req, res, next));
router.get('/', optionalAuth, (req, res, next) => routesController.findAll(req, res, next));
router.get('/:id', optionalAuth, validateParams(numericIdParamSchema), (req, res, next) =>
  routesController.findOne(req, res, next)
);
router.get('/:id/comments', validateParams(numericIdParamSchema), (req, res, next) =>
  commentsController.findByRoute(req, res, next)
);
router.post(
  '/:id/comments',
  requireAuth,
  validateParams(numericIdParamSchema),
  validateBody(createCommentBodySchema),
  (req, res, next) => {
    req.body.routeId = Number(req.params.id);
    return commentsController.create(req, res, next);
  }
);
router.patch(
  '/:id',
  requireAuth,
  validateParams(numericIdParamSchema),
  validateUpdateRoute,
  (req, res, next) => routesController.update(req, res, next)
);
router.post(
  '/:id/stops',
  requireAuth,
  validateRequest({ params: numericIdParamSchema, body: addRouteStopBodySchema }),
  (req, res, next) => routesController.addStop(req, res, next)
);
router.delete(
  '/:id/stops/:placeId',
  requireAuth,
  validateParams(removeRouteStopParamsSchema),
  (req, res, next) => routesController.removeStop(req, res, next)
);
router.delete('/:id', requireAuth, validateParams(numericIdParamSchema), (req, res, next) =>
  routesController.remove(req, res, next)
);

export default router;
