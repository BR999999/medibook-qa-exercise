import { useState, useEffect } from 'react'
import * as api from '../services/api'

function MyAppointments() {
  const [appointments, setAppointments] = useState([])
  const [loading, setLoading] = useState(true)
  const [cancellingId, setCancellingId] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    loadAppointments()
  }, [])

  const loadAppointments = async () => {
    try {
      const data = await api.getAppointments()
      setAppointments(data.appointments || [])
    } catch (err) {
      setError('Failed to load appointments')
    } finally {
      setLoading(false)
    }
  }

  const handleCancel = async (appointmentId) => {
    if (!confirm('Are you sure you want to cancel this appointment?')) {
      return
    }

    setCancellingId(appointmentId)
    setError(null)

    try {
      await api.cancelAppointment(appointmentId, 'Cancelled by patient')
      // Refresh appointments
      loadAppointments()
    } catch (err) {
      setError(err.message || 'Failed to cancel appointment')
    } finally {
      setCancellingId(null)
    }
  }

  const formatDate = (isoString) => {
    return new Date(isoString).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    })
  }

  const canCancel = (appointment) => {
    if (appointment.status !== 'confirmed') return false
    const appointmentTime = new Date(appointment.datetime)
    const now = new Date()
    const hoursUntil = (appointmentTime - now) / (1000 * 60 * 60)
    return hoursUntil >= 2
  }

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner"></div>
        Loading appointments...
      </div>
    )
  }

  return (
    <div>
      <h1 style={{ marginBottom: '30px' }}>My Appointments</h1>

      {error && <div className="alert alert-error">{error}</div>}

      {appointments.length === 0 ? (
        <div className="card">
          <p style={{ color: '#718096' }}>
            You don't have any appointments yet.
          </p>
        </div>
      ) : (
        <div className="appointment-list">
          {appointments.map(apt => (
            <div key={apt.id} className="appointment-item">
              <div className="details">
                <h3>{apt.provider?.name}</h3>
                <p className="datetime">{formatDate(apt.datetime)}</p>
                <p className="type">
                  {apt.type === 'telehealth' ? 'Video Call' : 'In-Person'}
                  {apt.type === 'telehealth' && apt.status === 'confirmed' && (
                    <button
                      className="btn btn-secondary"
                      style={{ marginLeft: '10px', padding: '4px 10px', fontSize: '0.8rem' }}
                      onClick={() => alert('Telehealth link will be available 15 minutes before appointment')}
                    >
                      Join Call
                    </button>
                  )}
                </p>
                <p style={{ color: '#718096', fontSize: '0.9rem', marginTop: '5px' }}>
                  {apt.reason}
                </p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}>
                <span className={`status status-${apt.status}`}>
                  {apt.status}
                </span>
                {canCancel(apt) && (
                  <button
                    className="btn btn-danger"
                    style={{ padding: '6px 12px', fontSize: '0.875rem' }}
                    onClick={() => handleCancel(apt.id)}
                    disabled={cancellingId === apt.id}
                  >
                    {cancellingId === apt.id ? 'Cancelling...' : 'Cancel'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default MyAppointments
