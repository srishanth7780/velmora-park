export class ApiResponse {
  constructor({ statusCode = 200, message = 'Success', data = null, meta = null, requestId = null }) {
    this.success = statusCode >= 200 && statusCode < 400;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
    this.meta = meta;
    this.requestId = requestId;
    this.timestamp = new Date().toISOString();
  }

  static send(res, { statusCode = 200, message = 'Success', data = null, meta = null }) {
    const payload = new ApiResponse({
      statusCode,
      message,
      data,
      meta,
      requestId: res.req?.requestId || null,
    });
    return res.status(statusCode).json(payload);
  }
}
