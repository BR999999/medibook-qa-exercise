/**
 * AppointmentBooking Component
 */

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../services/api'

/** YYYY-MM-DD in the browser's local calendar (avoids UTC shifting the picker min/max to "yesterday"). */
function formatLocalYmd(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function parseHmToMinutes(hm) {
  const [h, m] = hm.split(':').map(Number)
  return h * 60 + m
}

/** 30-minute slot start times from schedule start (inclusive) to end (exclusive), matching server mock schedule. */
function slotsForScheduleRange(startHm, endHm) {
  const start = parseHmToMinutes(startHm)
  const end = parseHmToMinutes(endHm)
  const slots = []
  for (let t = start; t < end; t += 30) {
    const hh = Math.floor(t / 60)
    const mm = t % 60
    slots.push(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`)
  }
  return slots
}

/** Latest bookable slot start for Mon–Thu (product rule: nothing after 16:30 even if schedule end drifts). */
const MON_THU_LAST_START_MINUTES = parseHmToMinutes('16:30')

// Hardcoded provider for simplified booking flow (schedule aligned with server `db.providers`)
const PROVIDER = {
  id: 'prov_test123',
  name: 'Dr. Sarah Chen',
  specialty: 'Cardiology',
  schedule: {
    monday: { start: '09:00', end: '17:00' },
    tuesday: { start: '09:00', end: '17:00' },
    wednesday: { start: '09:00', end: '17:00' },
    thursday: { start: '09:00', end: '17:00' },
    friday: { start: '09:00', end: '13:00' }
  }
}

function AppointmentBooking() {
  const navigate = useNavigate()

  const [selectedDate, setSelectedDate] = useState('')
  const [selectedTime, setSelectedTime] = useState('')
  const [reason, setReason] = useState('')
  const [appointmentType, setAppointmentType] = useState('in-person')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(false)

  const today = new Date()
  const minDateStr = formatLocalYmd(today)
  const maxCap = new Date(today)
  maxCap.setDate(maxCap.getDate() + 60)
  const maxDateStr = formatLocalYmd(maxCap)

  const timeSlots = useMemo(() => {
    if (!selectedDate) {
      const ref = PROVIDER.schedule.monday
      return slotsForScheduleRange(ref.start, ref.end).filter(
        (s) => parseHmToMinutes(s) <= MON_THU_LAST_START_MINUTES
      )
    }
    const localNoon = new Date(`${selectedDate}T12:00:00`)
    const weekday = localNoon.getDay()
    const key = WEEKDAY_KEYS[weekday]
    const day = PROVIDER.schedule[key]
    if (!day) return []
    const raw = slotsForScheduleRange(day.start, day.end)
    if (weekday >= 1 && weekday <= 4) {
      return raw.filter((s) => parseHmToMinutes(s) <= MON_THU_LAST_START_MINUTES)
    }
    return raw
  }, [selectedDate])

  useEffect(() => {
    if (selectedTime && !timeSlots.includes(selectedTime)) {
      setSelectedTime('')
    }
  }, [selectedTime, timeSlots])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    // Client-side validation
    if (reason.length < 10) {
      setError('Please provide more details about your visit (at least 10 characters)')
      setSubmitting(false)
      return
    }

    if (!selectedDate || !selectedTime) {
      setError('Please select a date and time')
      setSubmitting(false)
      return
    }

    try {
      const slotDatetime = `${selectedDate}T${selectedTime}:00Z`

      await api.bookAppointment({
        provider_id: PROVIDER.id,
        slot_datetime: slotDatetime,
        type: appointmentType,
        reason: reason,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      })

      setSuccess(true)
      setTimeout(() => {
        navigate('/appointments')
      }, 2000)
    } catch (err) {
      if (err.status === 409) {
        setError('This slot is no longer available. Please select another time.')
      } else if (err.status === 403) {
        setError('Phone verification required. Please verify your phone number first.')
      } else {
        setError(err.message || 'Something went wrong. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="card">
        <div className="alert alert-success">
          <h2>Appointment Booked!</h2>
          <p>Your appointment with {PROVIDER.name} has been confirmed.</p>
          <p>Redirecting to your appointments...</p>
        </div>
      </div>
    )
  }

  return (
    <div>
      <h1 style={{ marginBottom: '30px' }}>Book Appointment</h1>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <h2>{PROVIDER.name}</h2>
        <p className="specialty" style={{ color: '#4299e1' }}>{PROVIDER.specialty}</p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="card">
          <h2>Select Date & Time</h2>

          <div className="form-group">
            <label>Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              min={minDateStr}
              max={maxDateStr}
              required
            />
          </div>

          <div className="form-group">
            <label>Time</label>
            <select
              value={selectedTime}
              onChange={(e) => setSelectedTime(e.target.value)}
              required
            >
              <option value="">Select a time</option>
              {timeSlots.map(slot => (
                <option key={slot} value={slot}>{slot}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="card">
          <h2>Appointment Details</h2>

          <div className="form-group">
            <label>Appointment Type</label>
            <select
              value={appointmentType}
              onChange={(e) => setAppointmentType(e.target.value)}
            >
              <option value="in-person">In-Person Visit</option>
              <option value="telehealth">Telehealth (Video Call)</option>
            </select>
          </div>

          <div className="form-group">
            <label>Reason for Visit (required)</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Please describe your symptoms or reason for visit..."
              maxLength={500}
              required
            />
            <div className="char-count">{reason.length}/500</div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Booking...' : 'Confirm Booking'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default AppointmentBooking
