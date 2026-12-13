import { Router } from 'express';
import { SeatHold } from '../../models/index.js';
import * as holdController from '../../controllers/holdController.js';
import { authenticate } from '../../middlewares/auth.js';
import { checkOwnership } from '../../middlewares/ownership.js';
import { antiScalperRateLimiter } from '../../middlewares/rateLimiter.js';
import { validate } from '../../middlewares/validate.js';
import {
  createHoldSchema,
  holdIdParamSchema,
  extendHoldSchema,
} from '../../validators/holdValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', holdController.listActiveHolds);
router.post('/', antiScalperRateLimiter, validate(createHoldSchema), holdController.createHold);
router.patch(
  '/:id/extend',
  antiScalperRateLimiter,
  validate(extendHoldSchema),
  checkOwnership(SeatHold, { paramKey: 'id', ownerField: 'userId', bypassRoles: ['admin'] }),
  holdController.extendHold
);
router.delete(
  '/:id',
  validate(holdIdParamSchema),
  checkOwnership(SeatHold, { paramKey: 'id', ownerField: 'userId', bypassRoles: ['admin', 'venue_manager'] }),
  holdController.releaseHold
);

export default router;
