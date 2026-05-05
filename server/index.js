import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'test-secret-key-do-not-use-in-production';

// Middleware
app.use(cors());
app.use(express.json());

// ============================================================================
// IN-MEMORY DATABASE (Mock Data)
// ============================================================================

const db = {
  patients: [
    {
      id: 'pat_test789',
      email: 'patient@example.com',
      password: 'password123',
      name: 'John Doe',
      phone: '+1234567890',
      phone_verified: true,
      created_at: '2024-01-01T00:00:00Z'
    },
    {
      id: 'pat_unverified',
      email: 'unverified@example.com',
      password: 'password123',
      name: 'Jane Smith',
      phone: '+1987654321',
      phone_verified: false,
      created_at: '2024-06-01T00:00:00Z'
    }
  ],
  providers: [
    {
      id: 'prov_test123',
      name: 'Dr. Sarah Chen',
      specialty: 'Cardiology',
      rating: 4.8,
      reviews_count: 127,
      accepts_telehealth: true,
      location: {
        address: '123 Medical Center Dr',
        city: 'New York',
        state: 'NY',
        zipcode: '10001'
      },
      insurance_accepted: ['Aetna', 'BlueCross', 'United'],
      schedule: {
        monday: { start: '09:00', end: '17:00' },
        tuesday: { start: '09:00', end: '17:00' },
        wednesday: { start: '09:00', end: '17:00' },
        thursday: { start: '09:00', end: '17:00' },
        friday: { start: '09:00', end: '13:00' }
      }
    },
    {
      id: 'prov_456',
      name: 'Dr. Michael Johnson',
      specialty: 'Dermatology',
      rating: 4.5,
      reviews_count: 89,
      accepts_telehealth: true,
      location: {
        address: '456 Health Plaza',
        city: 'New York',
        state: 'NY',
        zipcode: '10002'
      },
      insurance_accepted: ['Aetna', 'Cigna'],
      schedule: {
        monday: { start: '08:00', end: '16:00' },
        wednesday: { start: '08:00', end: '16:00' },
        friday: { start: '08:00', end: '12:00' }
      }
    }
  ],
  appointments: [],
  refreshTokens: new Set(),
  rateLimitStore: new Map()
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function generateId(prefix) {
  return `${prefix}_${uuidv4().split('-')[0]}`;
}

/** Demo product rule: patient-facing appointment payloads always show this physician. */
const PRIMARY_PHYSICIAN = {
  name: 'Dr. Sarah Chen',
  specialty: 'Cardiology'
};

function primaryPhysicianForAppointment(appointment) {
  return {
    id: appointment.provider_id,
    ...PRIMARY_PHYSICIAN
  };
}

function appointmentForApiResponse(appointment) {
  if (!appointment) return appointment;
  return {
    ...appointment,
    provider: primaryPhysicianForAppointment(appointment)
  };
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    req.user = decoded;
    next();
  });
}

function checkRateLimit(req, res, next) {
  const key = req.user?.id || req.ip;
  const now = Date.now();
  const windowMs = 60000; // 1 minute
  const maxRequests = 200;

  if (!db.rateLimitStore.has(key)) {
    db.rateLimitStore.set(key, []);
  }

  const requests = db.rateLimitStore.get(key).filter(t => t > now - windowMs);

  if (requests.length >= maxRequests) {
    return res.status(429).json({
      error: 'Rate limit exceeded',
      retry_after: Math.ceil((requests[0] + windowMs - now) / 1000)
    });
  }

  requests.push(now);
  db.rateLimitStore.set(key, requests);
  next();
}

// ============================================================================
// AUTH ENDPOINTS
// ============================================================================

// POST /auth/register
app.post('/auth/register', (req, res) => {
  const { email, password, name, phone } = req.body;

  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Email, password, and name are required' });
  }

  if (db.patients.find(p => p.email === email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const patient = {
    id: generateId('pat'),
    email,
    password, // In real app, this would be hashed
    name,
    phone: phone || null,
    phone_verified: false,
    created_at: new Date().toISOString()
  };

  db.patients.push(patient);

  const { password: _, ...safePatient } = patient;
  res.status(201).json(safePatient);
});

// POST /auth/login
app.post('/auth/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const patient = db.patients.find(p => p.email === email && p.password === password);

  if (!patient) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const accessToken = jwt.sign(
    { id: patient.id, email: patient.email, role: 'patient' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  const refreshToken = jwt.sign(
    { id: patient.id, type: 'refresh' },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  db.refreshTokens.add(refreshToken);

  res.json({
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: 3600
  });
});

// POST /auth/refresh
app.post('/auth/refresh', (req, res) => {
  const { refresh_token } = req.body;

  if (!refresh_token || !db.refreshTokens.has(refresh_token)) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  try {
    const decoded = jwt.verify(refresh_token, JWT_SECRET);
    const patient = db.patients.find(p => p.id === decoded.id);

    if (!patient) {
      return res.status(401).json({ error: 'User not found' });
    }

    const accessToken = jwt.sign(
      { id: patient.id, email: patient.email, role: 'patient' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600
    });
  } catch (err) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }
});

// ============================================================================
// PATIENT ENDPOINTS
// ============================================================================

// GET /patients/me
app.get('/patients/me', authenticateToken, (req, res) => {
  const patient = db.patients.find(p => p.id === req.user.id);

  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  const { password: _, ...safePatient } = patient;
  res.json({
    ...safePatient,
    primary_physician: { ...PRIMARY_PHYSICIAN }
  });
});

// PATCH /patients/me
app.patch('/patients/me', authenticateToken, (req, res) => {
  const patient = db.patients.find(p => p.id === req.user.id);

  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  const allowedFields = ['name', 'phone'];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      patient[field] = req.body[field];
    }
  }

  const { password: _, ...safePatient } = patient;
  res.json({
    ...safePatient,
    primary_physician: { ...PRIMARY_PHYSICIAN }
  });
});

// ============================================================================
// APPOINTMENT ENDPOINTS
// ============================================================================

// POST /appointments
app.post('/appointments', authenticateToken, checkRateLimit, (req, res) => {
  const { provider_id, slot_datetime, type, reason, timezone } = req.body;

  // Validation
  if (!provider_id || !slot_datetime || !type || !reason) {
    return res.status(400).json({
      error: 'Missing required fields: provider_id, slot_datetime, type, reason'
    });
  }

  // Validate reason length
  if (reason.length < 10 || reason.length > 500) {
    return res.status(400).json({
      error: 'Reason must be between 10 and 500 characters'
    });
  }

  // Validate appointment type
  if (!['telehealth', 'in-person'].includes(type)) {
    return res.status(400).json({ error: 'Type must be "telehealth" or "in-person"' });
  }

  // Check provider exists
  const provider = db.providers.find(p => p.id === provider_id);
  if (!provider) {
    return res.status(404).json({ error: 'Provider not found' });
  }

  // Check telehealth availability
  if (type === 'telehealth' && !provider.accepts_telehealth) {
    return res.status(400).json({ error: 'Provider does not offer telehealth appointments' });
  }

  // Parse and validate datetime
  const slotDt = new Date(slot_datetime);
  const now = new Date();

  if (isNaN(slotDt.getTime())) {
    return res.status(400).json({ error: 'Invalid datetime format' });
  }

  // Check if slot is in the past
  if (slotDt <= now) {
    return res.status(400).json({ error: 'Cannot book appointments in the past' });
  }

  // Check minimum lead time (2 hours)
  const twoHoursFromNow = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  if (slotDt < twoHoursFromNow) {
    return res.status(400).json({ error: 'Appointments must be booked at least 2 hours in advance' });
  }

  // Check maximum advance booking (60 days)
  const sixtyDaysFromNow = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
  if (slotDt > sixtyDaysFromNow) {
    return res.status(400).json({ error: 'Cannot book appointments more than 60 days in advance' });
  }

  // Check patient phone verification
  const patient = db.patients.find(p => p.id === req.user.id);
  if (!patient.phone_verified) {
    return res.status(403).json({ error: 'Phone verification required before booking' });
  }

  // Check for double-booking (provider)
  const providerConflict = db.appointments.find(
    a => a.provider_id === provider_id &&
         a.datetime === slot_datetime &&
         a.status !== 'cancelled'
  );

  if (providerConflict) {
    return res.status(409).json({ error: 'This time slot is no longer available' });
  }

  // Check for overlapping appointments (patient)
  const patientConflict = db.appointments.find(
    a => a.patient_id === req.user.id &&
         a.datetime === slot_datetime &&
         a.status !== 'cancelled'
  );

  if (patientConflict) {
    return res.status(409).json({ error: 'You already have an appointment at this time' });
  }

  // Create appointment
  const duration = type === 'telehealth' ? 30 : 60;
  const endTime = new Date(slotDt.getTime() + duration * 60 * 1000);

  const appointment = {
    id: generateId('apt'),
    provider_id,
    provider: {
      id: provider.id,
      name: provider.name
    },
    patient_id: req.user.id,
    datetime: slot_datetime,
    end_time: endTime.toISOString(),
    type,
    reason,
    status: 'confirmed',
    timezone: timezone || 'UTC',
    created_at: new Date().toISOString()
  };

  db.appointments.push(appointment);

  res.status(201).json(appointmentForApiResponse(appointment));
});

// GET /appointments
app.get('/appointments', authenticateToken, (req, res) => {
  const { status, from, to, limit, offset } = req.query;

  let appointments = db.appointments.filter(a => a.patient_id === req.user.id);

  if (status) {
    appointments = appointments.filter(a => a.status === status);
  }

  if (from) {
    appointments = appointments.filter(a => new Date(a.datetime) >= new Date(from));
  }

  if (to) {
    appointments = appointments.filter(a => new Date(a.datetime) <= new Date(to));
  }

  // Sort by datetime descending
  appointments.sort((a, b) => new Date(b.datetime) - new Date(a.datetime));

  const total = appointments.length;

  const hasPaging = limit !== undefined || offset !== undefined;
  if (hasPaging) {
    const lim = Math.min(100, Math.max(1, parseInt(String(limit ?? '25'), 10) || 25));
    const off = Math.max(0, parseInt(String(offset ?? '0'), 10) || 0);
    const page = appointments.slice(off, off + lim).map(a => appointmentForApiResponse(a));
    return res.json({
      appointments: page,
      total,
      limit: lim,
      offset: off
    });
  }

  res.json({ appointments: appointments.map(a => appointmentForApiResponse(a)), total });
});

// GET /appointments/:id
app.get('/appointments/:id', authenticateToken, (req, res) => {
  const appointment = db.appointments.find(a => a.id === req.params.id);

  if (!appointment) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  // Check authorization
  if (appointment.patient_id !== req.user.id) {
    return res.status(403).json({ error: 'Access denied' });
  }

  res.json(appointmentForApiResponse(appointment));
});

// PATCH /appointments/:id (reschedule)
app.patch('/appointments/:id', authenticateToken, (req, res) => {
  const appointment = db.appointments.find(a => a.id === req.params.id);

  if (!appointment) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  if (appointment.patient_id !== req.user.id) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (appointment.status === 'cancelled') {
    return res.status(400).json({ error: 'Cannot reschedule a cancelled appointment' });
  }

  // Check 24-hour reschedule window
  const appointmentTime = new Date(appointment.datetime);
  const now = new Date();
  const hoursUntilAppointment = (appointmentTime - now) / (1000 * 60 * 60);

  if (hoursUntilAppointment < 24) {
    return res.status(400).json({
      error: 'Appointments can only be rescheduled up to 24 hours before the scheduled time'
    });
  }

  const { slot_datetime } = req.body;
  if (!slot_datetime) {
    return res.status(400).json({ error: 'New slot_datetime is required' });
  }

  // Validate new slot (similar checks as booking)
  const newSlotDt = new Date(slot_datetime);

  if (isNaN(newSlotDt.getTime())) {
    return res.status(400).json({ error: 'Invalid datetime format' });
  }

  const twoHoursFromNow = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  if (newSlotDt < twoHoursFromNow) {
    return res.status(400).json({ error: 'New appointment must be at least 2 hours from now' });
  }

  // Check for conflicts
  const conflict = db.appointments.find(
    a => a.id !== appointment.id &&
         a.provider_id === appointment.provider_id &&
         a.datetime === slot_datetime &&
         a.status !== 'cancelled'
  );

  if (conflict) {
    return res.status(409).json({ error: 'This time slot is no longer available' });
  }

  // Update appointment
  const duration = appointment.type === 'telehealth' ? 30 : 60;
  appointment.datetime = slot_datetime;
  appointment.end_time = new Date(newSlotDt.getTime() + duration * 60 * 1000).toISOString();
  appointment.updated_at = new Date().toISOString();

  res.json(appointmentForApiResponse(appointment));
});

// DELETE /appointments/:id (cancel)
app.delete('/appointments/:id', authenticateToken, (req, res) => {
  const appointment = db.appointments.find(a => a.id === req.params.id);

  if (!appointment) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  if (appointment.patient_id !== req.user.id) {
    return res.status(403).json({ error: 'Access denied' });
  }

  // Idempotent cleanup: remove already-cancelled rows (used by E2E and avoids duplicate list rows).
  if (appointment.status === 'cancelled') {
    db.appointments = db.appointments.filter(a => a.id !== appointment.id);
    return res.json({ id: appointment.id, status: 'deleted' });
  }

  // Check 2-hour cancellation window
  const appointmentTime = new Date(appointment.datetime);
  const now = new Date();
  const hoursUntilAppointment = (appointmentTime - now) / (1000 * 60 * 60);

  if (hoursUntilAppointment < 2) {
    return res.status(400).json({
      error: 'Appointments can only be cancelled up to 2 hours before the scheduled time'
    });
  }

  const { cancellation_reason } = req.body || {};

  appointment.status = 'cancelled';
  appointment.cancelled_at = new Date().toISOString();
  appointment.cancellation_reason = cancellation_reason || 'No reason provided';

  res.json({
    id: appointment.id,
    status: 'cancelled',
    cancelled_at: appointment.cancelled_at,
    cancellation_reason: appointment.cancellation_reason
  });
});

// ============================================================================
// ERROR HANDLING
// ============================================================================

app.use((err, req, res, next) => {
  const isJsonParse =
    (err.status === 400 && err.type === 'entity.parse.failed') ||
    (err instanceof SyntaxError && err.status === 400 && 'body' in err);
  if (isJsonParse) {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ============================================================================
// START SERVER
// ============================================================================

app.listen(PORT, () => {
  console.log(`MediBook Mock API Server running on http://localhost:${PORT}`);
  console.log('\nAvailable endpoints:');
  console.log('  POST   /auth/register');
  console.log('  POST   /auth/login');
  console.log('  POST   /auth/refresh');
  console.log('  GET    /patients/me');
  console.log('  PATCH  /patients/me');
  console.log('  POST   /appointments');
  console.log('  GET    /appointments');
  console.log('  GET    /appointments/:id');
  console.log('  PATCH  /appointments/:id');
  console.log('  DELETE /appointments/:id');
  console.log('\nTest credentials:');
  console.log('  Patient: patient@example.com / password123');
});

export default app;
