export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Velmora Park — 3D Interactive Stadium Ticketing Engine API',
    version: '1.0.0',
    description:
      'Enterprise MERN + React Three Fiber ticketing engine featuring ACID seat locks, idempotent checkout, streaming CSV/NDJSON ETL ingestion, cursor exports, HTTP 206 3D asset streaming, HMAC-SHA256 QR e-tickets, and refresh token rotation with reuse detection.',
  },
  servers: [
    { url: '/api/v1', description: 'Version 1 REST API' },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ApiResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          statusCode: { type: 'integer' },
          message: { type: 'string' },
          data: { type: 'object', nullable: true },
          meta: { type: 'object', nullable: true },
          requestId: { type: 'string' },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'MongoDB ping, ACID mode, active holds count, and memory diagnostics',
        responses: { 200: { description: 'Healthy' }, 503: { description: 'Degraded' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new fan account (issues Access JWT + HttpOnly Refresh cookie)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Jordan Vance' },
                  email: { type: 'string', example: 'jordan@velmora.test' },
                  password: { type: 'string', example: 'Velmora2027!' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Registered' }, 409: { description: 'Email exists' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with brute-force lockout protection (5 attempts -> 15m lock)',
        responses: { 200: { description: 'Authenticated' }, 423: { description: 'Account locked' } },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token cookie with automatic reuse detection',
        responses: { 200: { description: 'Rotated' }, 401: { description: 'Invalid or reused token' } },
      },
    },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Revoke current session', responses: { 200: { description: 'Logged out' } } } },
    '/auth/logout-all': {
      post: { tags: ['Auth'], security: [{ BearerAuth: [] }], summary: 'Revoke all sessions across devices', responses: { 200: { description: 'All revoked' } } },
    },
    '/auth/forgot-password': { post: { tags: ['Auth'], summary: 'Request single-use expiring reset token', responses: { 200: { description: 'Dispatched' } } } },
    '/auth/reset-password': { post: { tags: ['Auth'], summary: 'Reset password and revoke all sessions', responses: { 200: { description: 'Reset complete' } } } },
    '/auth/me': { get: { tags: ['Auth'], security: [{ BearerAuth: [] }], summary: 'Get authenticated profile', responses: { 200: { description: 'Profile' } } } },
    '/events': {
      get: { tags: ['Events'], summary: 'List events with filtering, full-text search, sorting, offset & cursor pagination', responses: { 200: { description: 'Event list' } } },
      post: { tags: ['Events'], security: [{ BearerAuth: [] }], summary: 'Create event (venue_manager/admin)', responses: { 201: { description: 'Created' } } },
    },
    '/events/{eventId}/stadium-overview': {
      get: {
        tags: ['3D Stadium'],
        summary: 'Live $facet aggregation of tier starting prices & per-section counts for 3D bowl hover tooltips',
        parameters: [{ name: 'eventId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: '3D Bowl Overview' } },
      },
    },
    '/events/{eventId}/sections/{sectionCode}/seats': {
      get: {
        tags: ['3D Stadium'],
        summary: 'Query 3D seat coordinates, live status, price, aisle, and sightline score for a section',
        parameters: [
          { name: 'eventId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'sectionCode', in: 'path', required: true, schema: { type: 'string', example: '113' } },
        ],
        responses: { 200: { description: '3D Section Seats' } },
      },
    },
    '/events/{eventId}/seats/{seatId}/pov': {
      get: {
        tags: ['3D Stadium'],
        summary: 'Exact 360-degree eye-level camera position [x,y,z], lookAt target, row elevation, and sightline score',
        parameters: [
          { name: 'eventId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'seatId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Seat POV Metadata' } },
      },
    },
    '/holds': {
      get: { tags: ['Holds'], security: [{ BearerAuth: [] }], summary: 'Get active 10-minute seat holds for current fan', responses: { 200: { description: 'Active holds' } } },
      post: { tags: ['Holds'], security: [{ BearerAuth: [] }], summary: 'Atomically lock up to 6 seats for 10 minutes (ACID transaction)', responses: { 201: { description: 'Held' }, 409: { description: 'Seat conflict' } } },
    },
    '/holds/{id}/extend': {
      patch: { tags: ['Holds'], security: [{ BearerAuth: [] }], summary: 'Extend active hold (max 2 times)', responses: { 200: { description: 'Extended' } } },
    },
    '/holds/{id}': {
      delete: { tags: ['Holds'], security: [{ BearerAuth: [] }], summary: 'Release seat hold back to available inventory', responses: { 200: { description: 'Released' } } },
    },
    '/orders': {
      get: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'List current fan orders & e-tickets', responses: { 200: { description: 'Orders' } } },
      post: {
        tags: ['Orders'],
        security: [{ BearerAuth: [] }],
        summary: 'Atomic idempotent checkout (requires Idempotency-Key header)',
        parameters: [{ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Order created' }, 200: { description: 'Idempotent replay' } },
      },
    },
    '/orders/{id}/refund': {
      post: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'Atomic refund: void tickets, restore seats, update AuditLog', responses: { 200: { description: 'Refunded' } } },
    },
    '/orders/{id}/tickets/{ticketId}/pdf': {
      get: { tags: ['Orders'], security: [{ BearerAuth: [] }], summary: 'Download QR-coded PDF e-ticket', responses: { 200: { description: 'application/pdf stream' } } },
    },
    '/tickets/verify': {
      post: { tags: ['Gate Operations'], security: [{ BearerAuth: [] }], summary: 'Verify HMAC-SHA256 QR payload and check in fan (gate_staff/venue_manager/admin)', responses: { 200: { description: 'Admitted' }, 409: { description: 'Duplicate or voided' } } },
    },
    '/analytics/box-office/{eventId}': {
      get: { tags: ['Analytics'], security: [{ BearerAuth: [] }], summary: 'MongoDB Aggregation box-office revenue, occupancy heatmap, price buckets & abandonment rate', responses: { 200: { description: 'Analytics' } } },
    },
    '/admin/imports': {
      post: { tags: ['Admin ETL'], security: [{ BearerAuth: [] }], summary: 'Upload 50,000+ seat manifest CSV/NDJSON (returns 202 Accepted + pollable jobId)', responses: { 202: { description: 'Queued' } } },
      get: { tags: ['Admin ETL'], security: [{ BearerAuth: [] }], summary: 'List streaming import jobs', responses: { 200: { description: 'Jobs' } } },
    },
    '/admin/imports/{jobId}': {
      get: { tags: ['Admin ETL'], security: [{ BearerAuth: [] }], summary: 'Poll streaming import job status & row counters', responses: { 200: { description: 'Job status' } } },
    },
    '/admin/imports/{jobId}/errors': {
      get: { tags: ['Admin ETL'], security: [{ BearerAuth: [] }], summary: 'Download dead-letter .jsonl error report', responses: { 200: { description: 'JSONL stream' } } },
    },
    '/admin/events/{eventId}/export-sales': {
      get: { tags: ['Admin ETL'], security: [{ BearerAuth: [] }], summary: 'Stream box-office orders directly from MongoDB cursor as CSV or NDJSON', responses: { 200: { description: 'Attachment stream' } } },
    },
    '/admin/assets/{filename}': {
      get: { tags: ['3D Assets'], summary: 'HTTP 206 Partial Content byte-range streaming for .glb models & videos', responses: { 206: { description: 'Partial Content' }, 200: { description: 'Full asset' } } },
    },
    '/admin/audit-logs': {
      get: { tags: ['Admin Ops'], security: [{ BearerAuth: [] }], summary: 'Inspect security & transactional AuditLog stream', responses: { 200: { description: 'Audit logs' } } },
    },
  },
};
