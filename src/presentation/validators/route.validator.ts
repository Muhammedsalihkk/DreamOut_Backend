import { validateBody } from '../middleware/validate.middleware';
import { createRouteSchema, updateRouteSchema } from './schemas';

export const validateCreateRoute = validateBody(createRouteSchema);
export const validateUpdateRoute = validateBody(updateRouteSchema);
