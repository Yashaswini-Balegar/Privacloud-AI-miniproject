const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * PRIVACLOUD AI HTTP Request Client
 */
export async function apiRequest(endpoint, options = {}) {
  const token = sessionStorage.getItem('privacloud_token') || localStorage.getItem('privacloud_token');

  const headers = {
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Handle FormData vs JSON
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  // Handle binary / export streams (images, PDF, CSV)
  const contentType = response.headers.get('content-type') || '';
  if (
    contentType.includes('image/') ||
    contentType.includes('application/pdf') ||
    contentType.includes('text/csv') ||
    contentType.includes('application/octet-stream')
  ) {
    if (!response.ok) {
      const err = new Error(`HTTP ${response.status}: Download failed`);
      err.status = response.status;
      throw err;
    }
    return response.blob();
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error || `HTTP ${response.status}: Request failed`);
    error.status = response.status;
    error.code = data.code;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  // Authentication
  login: (email, password) => apiRequest('/auth/login', { method: 'POST', body: { email, password } }),
  demoLogin: () => apiRequest('/auth/demo-login', { method: 'POST' }),
  signup: (email, password, name) => apiRequest('/auth/signup', { method: 'POST', body: { email, password, name } }),
  forgotPassword: (email) => apiRequest('/auth/forgot-password', { method: 'POST', body: { email } }),
  verifyResetOtp: (email, otp) => apiRequest('/auth/verify-reset-otp', { method: 'POST', body: { email, otp } }),
  resetPassword: (payload) => apiRequest('/auth/reset-password', { method: 'POST', body: payload }),
  changePassword: (currentPassword, newPassword, confirmPassword) => apiRequest('/auth/change-password', {
    method: 'POST',
    body: {
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword
    }
  }),
  getMe: () => apiRequest('/auth/me'),

  // Files & Quota
  uploadFile: (formData) => apiRequest('/upload', { method: 'POST', body: formData }),
  getFiles: () => apiRequest('/files'),
  listFiles: () => apiRequest('/files'),
  getFile: (id) => apiRequest(`/files/${id}`),
  deleteFile: (id) => apiRequest(`/files/${id}`, { method: 'DELETE' }),

  // Scanning & Previews
  scanFile: (id) => apiRequest(`/scan/${id}`, { method: 'POST' }),
  getMaskedPreview: (id) => apiRequest(`/scan/${id}/masked`),
  getOriginalPreview: (id) => apiRequest(`/scan/${id}/original`),

  // Secure Sharing (Sender)
  createShare: (id, recipientEmail) => apiRequest(`/share/${id}`, {
    method: 'POST',
    body: { recipient_email: recipientEmail }
  }),
  getShares: () => apiRequest('/shares'),
  revokeShare: (id) => apiRequest(`/share/${id}/revoke`, { method: 'POST' }),

  // Security Activity & Analytics
  getAnalyticsSummary: (params = '') => apiRequest(`/analytics/summary${params ? `?${params}` : ''}`),

  // Dual-Layer Audit Trail
  getPersonalActivity: (params = '') => apiRequest(`/audit/personal${params ? `?${params}` : ''}`),
  getProtectedAuditTrail: (params = '') => apiRequest(`/audit/protected${params ? `?${params}` : ''}`),
  archivePersonalEvent: (id) => apiRequest(`/audit/personal/${id}/archive`, { method: 'PATCH' }),
  restorePersonalEvent: (id) => apiRequest(`/audit/personal/${id}/restore`, { method: 'PATCH' }),
  bulkArchivePersonalEvents: (ids) => apiRequest('/audit/personal/bulk-archive', { method: 'POST', body: { ids } }),
  bulkRestorePersonalEvents: (ids) => apiRequest('/audit/personal/bulk-restore', { method: 'POST', body: { ids } }),
  deletePersonalEvent: (id) => apiRequest(`/audit/personal/${id}`, { method: 'DELETE' }),
  bulkDeletePersonalEvents: (ids) => apiRequest('/audit/personal/bulk-delete', { method: 'POST', body: { ids } }),
  clearPersonalHistory: (scope = 'all') => apiRequest(`/audit/personal?scope=${encodeURIComponent(scope)}`, { method: 'DELETE' }),
  exportPersonalActivity: (params = '') => apiRequest(`/audit/personal/export${params ? `?${params}` : ''}`),

  // Public Transfer & Recipient Verification
  getTransferInfo: (token) => fetch(`${API_BASE_URL}/transfer/${token}`).then(async res => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Failed to inspect link');
      err.status = res.status;
      err.code = data.code;
      err.data = data;
      throw err;
    }
    return data;
  }),

  requestOtp: (token, email) => fetch(`${API_BASE_URL}/transfer/${token}/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  }).then(async res => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Failed to request OTP');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }),

  verifyOtp: (token, email, otp) => fetch(`${API_BASE_URL}/transfer/${token}/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp })
  }).then(async res => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Failed to verify OTP');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }),

  downloadMaskedFile: async (token, email, downloadToken) => {
    const res = await fetch(`${API_BASE_URL}/transfer/${token}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, download_token: downloadToken })
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const err = new Error(data.error || 'Download failed or link expired');
      err.status = res.status;
      err.code = data.code;
      throw err;
    }
    return res.blob();
  }
};
