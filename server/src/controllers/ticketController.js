import * as ticketVerifyService from '../services/ticketVerifyService.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function verifyTicket(req, res) {
  const result = await ticketVerifyService.verifyAndCheckInTicket({
    qrPayload: req.body.qrPayload,
    gateName: req.body.gateName,
    commitCheckIn: req.body.commitCheckIn,
    staffUser: req.user,
    meta: { ip: req.ip, requestId: req.requestId },
  });

  return ApiResponse.send(res, {
    statusCode: result.admitted ? 200 : 409,
    message: result.message,
    data: result,
  });
}
