import { Router } from 'express';
import * as ticketController from '../../controllers/ticketController.js';
import { authenticate } from '../../middlewares/auth.js';
import { authorize } from '../../middlewares/rbac.js';
import { validate } from '../../middlewares/validate.js';
import { verifyTicketSchema } from '../../validators/ticketValidator.js';

const router = Router();

router.post(
  '/verify',
  authenticate,
  authorize('gate_staff', 'venue_manager', 'admin'),
  validate(verifyTicketSchema),
  ticketController.verifyTicket
);

export default router;
