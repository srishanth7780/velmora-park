import { Router } from 'express';
import * as eventController from '../../controllers/eventController.js';
import { authenticate, optionalAuth } from '../../middlewares/auth.js';
import { authorize } from '../../middlewares/rbac.js';
import { standardReadRateLimiter } from '../../middlewares/rateLimiter.js';
import { validate } from '../../middlewares/validate.js';
import {
  eventIdParamSchema,
  createEventSchema,
  updateEventSchema,
  listEventsQuerySchema,
  sectionSeatsSchema,
  seatPovSchema,
} from '../../validators/eventValidator.js';

const router = Router();

router.get('/', standardReadRateLimiter, validate(listEventsQuerySchema), eventController.listEvents);
router.get('/:eventId', standardReadRateLimiter, validate(eventIdParamSchema), eventController.getEvent);
router.get(
  '/:eventId/stadium-overview',
  standardReadRateLimiter,
  validate(eventIdParamSchema),
  eventController.getStadiumOverview
);
router.get(
  '/:eventId/sections/:sectionCode/seats',
  standardReadRateLimiter,
  optionalAuth,
  validate(sectionSeatsSchema),
  eventController.getSectionSeats
);
router.get(
  '/:eventId/seats/:seatId/pov',
  standardReadRateLimiter,
  validate(seatPovSchema),
  eventController.getSeatPov
);

router.post(
  '/',
  authenticate,
  authorize('venue_manager', 'admin'),
  validate(createEventSchema),
  eventController.createEvent
);
router.patch(
  '/:eventId',
  authenticate,
  authorize('venue_manager', 'admin'),
  validate(updateEventSchema),
  eventController.updateEvent
);
router.delete(
  '/:eventId',
  authenticate,
  authorize('venue_manager', 'admin'),
  validate(eventIdParamSchema),
  eventController.deleteEvent
);

export default router;
