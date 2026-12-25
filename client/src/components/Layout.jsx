import { Activity, BarChart3, Droplet, LogOut, Stethoscope } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function Layout() {
  const { user, logout } = useAuth();
  const isDoctor = user?.role === 'doctor';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to={isDoctor ? '/doctor' : '/'} className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Droplet size={18} strokeWidth={2.2} />
            </span>
            <span>Sweety</span>
          </NavLink>

          <nav className="nav-links" aria-label="Main navigation">
            {isDoctor ? (
              <NavLink
                to="/doctor"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                <Stethoscope size={16} />
                <span>Doctor Portal</span>
              </NavLink>
            ) : (
              <>
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  <BarChart3 size={16} />
                  <span>Dashboard</span>
                </NavLink>
                <NavLink
                  to="/readings"
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  <Activity size={16} />
                  <span>Readings</span>
                </NavLink>
              </>
            )}
          </nav>

          <div className="user-area">
            {isDoctor && (
              <span
                className="badge"
                style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
              >
                Doctor
              </span>
            )}
            <span className="user-name">{user?.name}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              <LogOut size={15} />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="page-container">
        <Outlet />
      </main>
    </div>
  );
}
