import * as eventService from '../services/eventService.js';
import * as analyticsService from '../services/stadiumAnalyticsService.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function listEvents(req, res) {
  const { items, meta } = await eventService.listEvents(req.query);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Events retrieved.',
    data: { events: items },
    meta,
  });
}

export async function getEvent(req, res) {
  const event = await eventService.getEventById(req.params.eventId);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Event details retrieved.',
    data: { event },
  });
}

export async function createEvent(req, res) {
  const event = await eventService.createEvent(req.body, req.user._id);
  return ApiResponse.send(res, {
    statusCode: 201,
    message: 'Event created with 24 Velmora Park 3D stadium sections.',
    data: { event },
  });
}

export async function updateEvent(req, res) {
  const event = await eventService.updateEvent(req.params.eventId, req.body);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Event updated.',
    data: { event },
  });
}

export async function deleteEvent(req, res) {
  const result = await eventService.deleteEvent(req.params.eventId);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Event deleted.',
    data: result,
  });
}

export async function getStadiumOverview(req, res) {
  const overview = await analyticsService.getStadiumOverview(req.params.eventId);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Live 3D stadium bowl overview retrieved.',
    data: overview,
  });
}

export async function getSectionSeats(req, res) {
  const result = await eventService.getSectionSeats(
    req.params.eventId,
    req.params.sectionCode,
    req.query,
    req.user?.id || null
  );
  return ApiResponse.send(res, {
    statusCode: 200,
    message: `3D seats for Section ${req.params.sectionCode} retrieved.`,
    data: {
      event: result.event,
      section: result.section,
      seats: result.seats,
    },
    meta: result.meta,
  });
}

export async function getSeatPov(req, res) {
  const pov = await eventService.getSeatPov(req.params.eventId, req.params.seatId);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: '360-degree seat POV coordinates retrieved.',
    data: { pov },
  });
}
