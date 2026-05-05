import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import * as api from '../services/api'

function Dashboard() {
  const { user } = useAuth()
  const [upcomingAppointments, setUpcomingAppointments] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.getAppointments({ status: 'confirmed' })
      .then(data => {
        // Filter to only upcoming appointments
        const now = new Date()
        const upcoming = data.appointments
          .filter(apt => new Date(apt.datetime) > now)
          .slice(0, 3)
        setUpcomingAppointments(upcoming)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const formatDate = (isoString) => {
    return new Date(isoString).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    })
  }

  return (
    <div>
      <h1 style={{ marginBottom: '30px' }}>Welcome back, {user?.name}!</h1>

      <div className="card">
        <h2>Quick Actions</h2>
        <div style={{ display: 'flex', gap: '15px', marginTop: '15px' }}>
          <Link to="/book" className="btn btn-primary">
            Book Appointment
          </Link>
          <Link to="/appointments" className="btn btn-secondary">
            View All Appointments
          </Link>
        </div>
      </div>

      <div className="card">
        <h2>Upcoming Appointments</h2>
        {loading ? (
          <div className="loading">
            <div className="spinner"></div>
            Loading...
          </div>
        ) : upcomingAppointments.length === 0 ? (
          <p style={{ color: '#718096', marginTop: '15px' }}>
            No upcoming appointments. <Link to="/book">Book one now!</Link>
          </p>
        ) : (
          <div className="appointment-list" style={{ marginTop: '15px' }}>
            {upcomingAppointments.map(apt => (
              <div key={apt.id} className="appointment-item">
                <div className="details">
                  <h3>{apt.provider?.name}</h3>
                  <p className="datetime">{formatDate(apt.datetime)}</p>
                  <p className="type">{apt.type === 'telehealth' ? 'Video Call' : 'In-Person'}</p>
                </div>
                <span className={`status status-${apt.status}`}>
                  {apt.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default Dashboard
