import * as analyticsService from '../services/stadiumAnalyticsService.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function getBoxOfficeAnalytics(req, res) {
  const analytics = await analyticsService.getBoxOfficeAnalytics(req.params.eventId);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Box-office revenue and demand analytics retrieved.',
    data: analytics,
  });
}
