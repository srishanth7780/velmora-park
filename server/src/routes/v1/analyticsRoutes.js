import { Router } from 'express';
import * as analyticsController from '../../controllers/analyticsController.js';
import { authenticate } from '../../middlewares/auth.js';
import { authorize } from '../../middlewares/rbac.js';
import { validate } from '../../middlewares/validate.js';
import { eventIdParamSchema } from '../../validators/eventValidator.js';

const router = Router();

router.get(
  '/box-office/:eventId',
  authenticate,
  authorize('venue_manager', 'admin'),
  validate(eventIdParamSchema),
  analyticsController.getBoxOfficeAnalytics
);

export default router;
