/**
 * API Service
 *
 * Handles all communication with the MediBook backend API.
 */

const API_BASE_URL = '/api'

async function getAuthToken() {
  return localStorage.getItem('access_token')
}

async function request(endpoint, options = {}) {
  const token = await getAuthToken()

  const config = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  }

  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, config)

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }))
    const err = new Error(error.error || 'Request failed')
    err.status = response.status
    err.data = error
    throw err
  }

  return response.json()
}

// Auth
export async function login(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  })
}

export async function register(data) {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data)
  })
}

// Profile
export async function getProfile() {
  return request('/patients/me')
}

export async function updateProfile(data) {
  return request('/patients/me', {
    method: 'PATCH',
    body: JSON.stringify(data)
  })
}

// Appointments
export async function bookAppointment(data) {
  return request('/appointments', {
    method: 'POST',
    body: JSON.stringify(data)
  })
}

export async function getAppointments(filters = {}) {
  const params = new URLSearchParams(filters)
  return request(`/appointments?${params}`)
}

export async function getAppointment(id) {
  return request(`/appointments/${id}`)
}

export async function rescheduleAppointment(id, newSlotDatetime) {
  return request(`/appointments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ slot_datetime: newSlotDatetime })
  })
}

export async function cancelAppointment(id, reason) {
  return request(`/appointments/${id}`, {
    method: 'DELETE',
    body: JSON.stringify({ cancellation_reason: reason })
  })
}
