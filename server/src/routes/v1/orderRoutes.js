import { Router } from 'express';
import { Order } from '../../models/index.js';
import * as orderController from '../../controllers/orderController.js';
import { authenticate } from '../../middlewares/auth.js';
import { checkOwnership } from '../../middlewares/ownership.js';
import { antiScalperRateLimiter } from '../../middlewares/rateLimiter.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.js';
import { validate } from '../../middlewares/validate.js';
import {
  createOrderSchema,
  orderIdParamSchema,
  refundOrderSchema,
  orderTicketPdfParamSchema,
} from '../../validators/orderValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', orderController.listMyOrders);
router.post(
  '/',
  antiScalperRateLimiter,
  validate(createOrderSchema),
  requireIdempotencyKey,
  orderController.createOrder
);
router.get(
  '/:id',
  validate(orderIdParamSchema),
  checkOwnership(Order, { paramKey: 'id', ownerField: 'userId', bypassRoles: ['admin', 'venue_manager'] }),
  orderController.getOrder
);
router.post(
  '/:id/refund',
  antiScalperRateLimiter,
  validate(refundOrderSchema),
  checkOwnership(Order, { paramKey: 'id', ownerField: 'userId', bypassRoles: ['admin', 'venue_manager'] }),
  orderController.refundOrder
);
router.get(
  '/:id/tickets/:ticketId/pdf',
  validate(orderTicketPdfParamSchema),
  checkOwnership(Order, { paramKey: 'id', ownerField: 'userId', bypassRoles: ['admin', 'venue_manager'] }),
  orderController.downloadOrderTicketPdf
);

export default router;
