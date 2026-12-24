import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const PORTAL_NAMES = {
  student: 'Student / Staff Portal',
  staff: 'Student / Staff Portal',
  librarian: 'Librarian Portal',
  admin: 'System Administrator Portal',
};

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (user?.role === 'librarian' || user?.role === 'admin') {
      api
        .get('/members?status=PendingActivation')
        .then((data) => setPendingCount(data.members?.length || 0))
        .catch(() => setPendingCount(0));
    }
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [];
  if (user?.role === 'student' || user?.role === 'staff') {
    navItems.push(
      { to: '/catalog', label: 'Catalog Search', icon: '🔍' },
      { to: '/my-account', label: 'My Account', icon: '👤' }
    );
  }
  if (user?.role === 'librarian') {
    navItems.push(
      { to: '/librarian/dashboard', label: 'Dashboard', icon: '📊' },
      { to: '/librarian/circulation', label: 'Borrow / Return', icon: '⇄' },
      { to: '/librarian/catalog', label: 'Catalog Mgmt', icon: '📚' },
      {
        to: '/librarian/members',
        label: 'Member Mgmt',
        icon: '👥',
        badge: pendingCount > 0 ? pendingCount : null,
      },
      { to: '/librarian/reports', label: 'Reports', icon: '📈' }
    );
  }
  if (user?.role === 'admin') {
    navItems.push(
      { to: '/admin/users', label: 'User Management', icon: '🛡' },
      { to: '/admin/config', label: 'System Config', icon: '⚙' },
      { to: '/admin/backups', label: 'Backup & Recovery', icon: '💾' },
      { to: '/admin/logs', label: 'Monitoring & Logs', icon: '📜' },
      { to: '/librarian/dashboard', label: 'Library Dashboard', icon: '📊' },
      { to: '/librarian/circulation', label: 'Borrow / Return', icon: '⇄' },
      { to: '/librarian/catalog', label: 'Catalog Mgmt', icon: '📚' },
      {
        to: '/librarian/members',
        label: 'Member Mgmt',
        icon: '👥',
        badge: pendingCount > 0 ? pendingCount : null,
      },
      { to: '/librarian/reports', label: 'Reports', icon: '📈' }
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="brand-btn"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
          >
            ☰
          </button>
          <div>
            <span className="brand-title">JIT LMS</span>
            <span className="brand-subtitle">
              {PORTAL_NAMES[user?.role] || 'Library Management System'}
            </span>
          </div>
        </div>
        <div className="topbar-right">
          <span>{user?.fullName || user?.username}</span>
          <span className="role-badge">{user?.role}</span>
          <button type="button" className="btn btn-sm btn-outline-light" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <div className="shell-body">
        <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
          <nav>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                title={item.label}
              >
                <span>
                  <span>{item.icon}</span>
                  {!collapsed && <span className="nav-label"> {item.label}</span>}
                </span>
                {!collapsed && item.badge ? (
                  <span className="nav-badge">{item.badge}</span>
                ) : null}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="main-content">{children}</main>
      </div>

      <footer className="footer">
        <span>Jimma Institute of Technology Library (JITL) — Integrated LMS</span>
        <span>Support: library@jit.ju.edu.et | Version 1.0.0</span>
      </footer>
    </div>
  );
}
