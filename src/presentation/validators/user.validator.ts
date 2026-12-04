import { validateBody } from '../middleware/validate.middleware';
import { registerUserSchema, updateUserSchema } from './schemas';

export const validateCreateUser = validateBody(registerUserSchema);
export const validateUpdateUser = validateBody(updateUserSchema);
