const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

/**
 * Generic request helper with automatic JSON parsing and error wrapping.
 */
async function request(endpoint, options = {}) {
  const { body, ...customOptions } = options;
  const headers = {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...customOptions.headers,
  };

  const config = {
    ...customOptions,
    headers,
    credentials: 'include',
    ...(body ? { body: JSON.stringify(body) } : {}),
  };

  const res = await fetch(`${API_BASE}${endpoint}`, config);

  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const errorMsg = data?.error?.message || data?.message || `Request failed with status ${res.status}`;
    const err = new Error(errorMsg);
    err.code = data?.error?.code || 'API_ERROR';
    err.details = data?.error?.details;
    err.status = res.status;
    throw err;
  }

  return data;
}

/**
 * Helper to download binary files (PDFs) directly in the browser.
 */
async function downloadBlob(endpoint, filename, options = {}) {
  const { body, method = 'GET' } = options;
  const headers = {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
  };

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    credentials: 'include',
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(errData?.error?.message || 'Failed to download report PDF');
  }

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

// Feasibility API
export const feasibilityApi = {
  evaluate: (payload) =>
    request('/feasibility', { method: 'POST', body: payload }),

  explain: (payload) =>
    request('/feasibility/explain', { method: 'POST', body: payload }),

  downloadPdf: (payload, filename = 'feasibility-report.pdf') =>
    downloadBlob('/feasibility/pdf', filename, { method: 'POST', body: payload }),

  regions: () =>
    request('/feasibility/regions', { method: 'GET' }),

  geocode: (q) =>
    request(`/feasibility/geocode?q=${encodeURIComponent(q)}`, { method: 'GET' }),

  surveyLookup: ({ state, district, surveyNo }) =>
    request(
      `/feasibility/survey?state=${encodeURIComponent(state)}&district=${encodeURIComponent(district || '')}&surveyNo=${encodeURIComponent(surveyNo)}`,
      { method: 'GET' }
    ),
};

// Auth API
export const authApi = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),

  register: (name, email, password) =>
    request('/auth/register', { method: 'POST', body: { name, email, password } }),

  getMe: () =>
    request('/auth/me', { method: 'GET' }),

  logout: () =>
    request('/auth/logout', { method: 'POST' }),
};

// Reports API
export const reportsApi = {
  list: (page = 1, limit = 10) =>
    request(`/reports?page=${page}&limit=${limit}`, { method: 'GET' }),

  getById: (id) =>
    request(`/reports/${id}`, { method: 'GET' }),

  deleteById: (id) =>
    request(`/reports/${id}`, { method: 'DELETE' }),

  downloadPdf: (id, filename = `feasibility-report-${id}.pdf`) =>
    downloadBlob(`/reports/${id}/pdf`, filename, { method: 'GET' }),
};

// Admin API (requires role === 'admin')
export const adminApi = {
  getStats: () =>
    request('/admin/stats', { method: 'GET' }),

  // Rules & LLM extraction
  listRules: (status) =>
    request(`/admin/rules${status ? `?status=${encodeURIComponent(status)}` : ''}`, { method: 'GET' }),

  createRule: (payload) =>
    request('/admin/rules', { method: 'POST', body: payload }),

  extractRule: (payload) =>
    request('/admin/rules/extract', { method: 'POST', body: payload }),

  updateRule: (id, payload) =>
    request(`/admin/rules/${id}`, { method: 'PATCH', body: payload }),

  approveRule: (id) =>
    request(`/admin/rules/${id}/approve`, { method: 'POST' }),

  deleteRule: (id) =>
    request(`/admin/rules/${id}`, { method: 'DELETE' }),

  // Zones
  listZones: () =>
    request('/admin/zones', { method: 'GET' }),

  createZone: (payload) =>
    request('/admin/zones', { method: 'POST', body: payload }),

  approveZone: (id) =>
    request(`/admin/zones/${id}/approve`, { method: 'POST' }),

  deleteZone: (id) =>
    request(`/admin/zones/${id}`, { method: 'DELETE' }),

  // All Reports
  listReports: (page = 1, limit = 15, verdict) =>
    request(
      `/admin/reports?page=${page}&limit=${limit}${verdict ? `&verdict=${encodeURIComponent(verdict)}` : ''}`,
      { method: 'GET' }
    ),

  // Users
  listUsers: () =>
    request('/admin/users', { method: 'GET' }),

  updateUserRole: (id, role) =>
    request(`/admin/users/${id}/role`, { method: 'PATCH', body: { role } }),
};

