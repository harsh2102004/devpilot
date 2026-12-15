import React, { useContext } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { User } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import DevPilotLogo from './DevPilotLogo';
import ThemeToggle from './ThemeToggle';

const Navbar = () => {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();

  if (!user && location.pathname === '/') {
    return null;
  }

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="navbar">
      <Link to={user ? "/dashboard" : "/"} className="navbar-brand">
        <DevPilotLogo size={26} />
        <span>DevPilot</span>
      </Link>

      <div className="navbar-user">
        <ThemeToggle />
        {user ? (
          <>
            <div className="user-badge">
              <User size={14} color="var(--text-secondary)" />
              <span style={{ fontWeight: 500, fontSize: '0.82rem' }}>{user.fullName || user.username}</span>
            </div>
            <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.32rem 0.75rem', fontSize: '0.8rem' }}>
              Logout
            </button>
          </>
        ) : null}
      </div>
    </nav>
  );
};

export default Navbar;
