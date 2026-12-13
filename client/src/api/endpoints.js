import { apiClient } from './axiosClient.js';

export const api = {
  // System
  getHealth: () => apiClient.get('/health').then((r) => r.data),

  // Auth
  register: (payload) => apiClient.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data),
  refresh: () => apiClient.post('/auth/refresh').then((r) => r.data),
  logout: () => apiClient.post('/auth/logout').then((r) => r.data),
  logoutAll: () => apiClient.post('/auth/logout-all').then((r) => r.data),
  me: () => apiClient.get('/auth/me').then((r) => r.data),
  forgotPassword: (email) => apiClient.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (payload) => apiClient.post('/auth/reset-password', payload).then((r) => r.data),

  // Users & Sessions
  getProfile: () => apiClient.get('/users/me').then((r) => r.data),
  updateProfile: (payload) => apiClient.patch('/users/me', payload).then((r) => r.data),
  getSessions: () => apiClient.get('/users/me/sessions').then((r) => r.data),
  revokeSession: (sessionId) => apiClient.delete(`/users/me/sessions/${sessionId}`).then((r) => r.data),

  // Events & 3D Stadium
  listEvents: (params = {}) => apiClient.get('/events', { params }).then((r) => r.data),
  getEvent: (eventId) => apiClient.get(`/events/${eventId}`).then((r) => r.data),
  getStadiumOverview: (eventId) => apiClient.get(`/events/${eventId}/stadium-overview`).then((r) => r.data),
  getSectionSeats: (eventId, sectionCode, params = {}) =>
    apiClient.get(`/events/${eventId}/sections/${sectionCode}/seats`, { params }).then((r) => r.data),
  getSeatPov: (eventId, seatId) =>
    apiClient.get(`/events/${eventId}/seats/${seatId}/pov`).then((r) => r.data),

  // Atomic Seat Holds
  getActiveHolds: () => apiClient.get('/holds').then((r) => r.data),
  createHold: (payload) => apiClient.post('/holds', payload).then((r) => r.data),
  extendHold: (holdId, extraMinutes = 3) =>
    apiClient.patch(`/holds/${holdId}/extend`, { extraMinutes }).then((r) => r.data),
  releaseHold: (holdId) => apiClient.delete(`/holds/${holdId}`).then((r) => r.data),

  // Atomic Idempotent Orders & E-Tickets
  checkoutOrder: (payload, idempotencyKey = null) =>
    apiClient
      .post('/orders', payload, {
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
      })
      .then((r) => r.data),
  listOrders: () => apiClient.get('/orders').then((r) => r.data),
  refundOrder: (orderId, reason) =>
    apiClient.post(`/orders/${orderId}/refund`, { reason }).then((r) => r.data),
  downloadTicketPdf: (orderId, ticketId) =>
    apiClient
      .get(`/orders/${orderId}/tickets/${ticketId}/pdf`, { responseType: 'blob' })
      .then((r) => r.data),

  // Gate Staff QR Scanner
  verifyTicket: (payload) => apiClient.post('/tickets/verify', payload).then((r) => r.data),

  // Analytics & Admin Ops
  getBoxOfficeAnalytics: (eventId) =>
    apiClient.get(`/analytics/box-office/${eventId}`).then((r) => r.data),
  uploadManifest: (eventId, file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('eventId', eventId);
    formData.append('manifest', file);
    return apiClient
      .post('/admin/imports', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress,
      })
      .then((r) => r.data);
  },
  listImportJobs: (eventId) =>
    apiClient.get('/admin/imports', { params: eventId ? { eventId } : {} }).then((r) => r.data),
  getImportJob: (jobId) => apiClient.get(`/admin/imports/${jobId}`).then((r) => r.data),
  downloadImportErrors: (jobId) =>
    apiClient.get(`/admin/imports/${jobId}/errors`, { responseType: 'text' }).then((r) => r.data),
  exportSalesStream: (eventId, format = 'csv') =>
    apiClient
      .get(`/admin/events/${eventId}/export-sales`, {
        params: { format },
        responseType: 'blob',
      })
      .then((r) => r.data),
  listAuditLogs: (params = {}) => apiClient.get('/admin/audit-logs', { params }).then((r) => r.data),
};
