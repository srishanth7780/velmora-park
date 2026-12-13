import { Router } from 'express';
import * as userController from '../../controllers/userController.js';
import { authenticate } from '../../middlewares/auth.js';
import { authorize } from '../../middlewares/rbac.js';
import { validate } from '../../middlewares/validate.js';
import { revokeSessionSchema } from '../../validators/authValidator.js';
import {
  updateProfileSchema,
  updateUserRoleSchema,
  listUsersQuerySchema,
} from '../../validators/userValidator.js';

const router = Router();

router.use(authenticate);

router.get('/me', userController.getProfile);
router.patch('/me', validate(updateProfileSchema), userController.updateProfile);
router.get('/me/sessions', userController.getActiveSessions);
router.delete('/me/sessions/:sessionId', validate(revokeSessionSchema), userController.revokeSession);
router.get('/me/orders', userController.getOrderHistory);

router.get('/', authorize('admin'), validate(listUsersQuerySchema), userController.listUsers);
router.patch('/:userId/role', authorize('admin'), validate(updateUserRoleSchema), userController.updateUserRole);

export default router;
