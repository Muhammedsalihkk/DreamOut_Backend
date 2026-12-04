import { validateBody } from '../middleware/validate.middleware';
import { loginSchema } from './schemas';

export const validateLogin = validateBody(loginSchema);
