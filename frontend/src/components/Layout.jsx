import { Outlet, NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function Layout() {
  const { user, logout } = useAuth()

  return (
    <div className="layout">
      <aside className="sidebar">
        <h1>MediBook</h1>
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/book">Book Appointment</NavLink>
          <NavLink to="/appointments">My Appointments</NavLink>
        </nav>
        <div style={{ marginTop: 'auto', paddingTop: '20px', borderTop: '1px solid #2c5282' }}>
          <p style={{ fontSize: '0.875rem', marginBottom: '10px' }}>{user?.name}</p>
          <button onClick={logout} className="btn btn-secondary" style={{ width: '100%' }}>
            Logout
          </button>
        </div>
      </aside>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  )
}

export default Layout
