const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'sweety_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  constructor(message, { status, errors } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors || {};
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data.error || 'Something went wrong. Please try again.', {
      status: response.status,
      errors: data.errors,
    });
  }

  return data;
}

export const authApi = {
  register(payload) {
    return request('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
  },
  login(payload) {
    return request('/auth/login', { method: 'POST', body: JSON.stringify(payload) });
  },
  me() {
    return request('/auth/me');
  },
};

export const readingsApi = {
  list(params = {}) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        search.set(key, String(value).trim());
      }
    });
    const qs = search.toString();
    return request(`/readings${qs ? `?${qs}` : ''}`);
  },
  create(payload) {
    return request('/readings', { method: 'POST', body: JSON.stringify(payload) });
  },
  update(id, payload) {
    return request(`/readings/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  },
  remove(id) {
    return request(`/readings/${id}`, { method: 'DELETE' });
  },
};

export const reportsApi = {
  get(date) {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request(`/reports${qs}`);
  },
};

export const doctorApi = {
  listPatients() {
    return request('/doctor/patients');
  },
  assignPatient(email) {
    return request('/doctor/patients', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  getPatientReports(patientId, date) {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request(`/doctor/patients/${patientId}/reports${qs}`);
  },
};

export const remindersApi = {
  list() {
    return request('/reminders');
  },
  run(date) {
    return request('/reminders/run', {
      method: 'POST',
      body: JSON.stringify(date ? { date } : {}),
    });
  },
};
