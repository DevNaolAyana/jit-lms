import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import JuLogo from './JuLogo';
import Footer from './Footer';

const ABOUT_LINKS = [
  { label: 'About The Library', href: 'https://ju.edu.et/ju-library/' },
  { label: 'Vision & Mission', href: 'https://ju.edu.et/about-ju/' },
  { label: 'Academic Calendar', href: 'https://ju.edu.et/academic-calendar/' },
  { label: 'Admission', href: 'https://ju.edu.et/admission/' },
  { label: 'ICT Development Office', href: 'https://ju.edu.et/ict/' },
  { label: 'Contact Us', href: 'https://ju.edu.et/contact-us/' },
];

const COLLEGE_LINKS = [
  { label: 'Institute of Technology', href: 'https://ju.edu.et/jit/' },
  { label: 'Agri & Veterinary Medicine', href: 'https://ju.edu.et/agri/' },
  { label: 'Health Institutes', href: 'https://ju.edu.et/health-institute/' },
  { label: 'Natural Science', href: 'https://ju.edu.et/natural-sciences/' },
  {
    label: 'Social Science',
    href: 'https://ju.edu.et/social-sciences-and-humanities/',
  },
  {
    label: 'Business & Economics',
    href: 'https://ju.edu.et/college-of-business-and-conomics/',
  },
  { label: 'Law & Governance', href: 'https://ju.edu.et/law-and-governance/' },
];

const E_RESOURCE_LINKS = [
  { label: 'JU Library Portal', href: 'https://ju.edu.et/ju-library/' },
  { label: 'ASTI Ethiopia', href: 'https://www.asti.cgiar.org/ethiopia' },
  { label: 'Community Radio', href: 'https://ju.edu.et/community-radio/' },
  { label: 'Jimma Medical Center', href: 'https://ju.edu.et/jimma-medical-center/' },
];

export default function Layout({ children, fullWidth = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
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
    setMobileOpen(false);
    navigate('/');
  };

  const toggleMenu = (key) => {
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const closeAll = () => {
    setMobileOpen(false);
    setOpenMenu(null);
  };

  const opacTarget = user ? '/student/search' : '/login';

  return (
    <div className="app-shell">
      {/* Tier 1 — Top Utility Bar (#0b437f) */}
      <div className="ju-utility-bar">
        <div className="container ju-utility-inner">
          <div className="ju-utility-left">
            <span className="ju-utility-item">
              <span className="ju-utility-icon">📍</span> President Building, Jimma
            </span>
            <span className="ju-utility-sep">|</span>
            <span className="ju-utility-item">
              <span className="ju-utility-icon">✉</span>{' '}
              <a href="mailto:ero@ju.edu.et">ero@ju.edu.et</a>
            </span>
            <span className="ju-utility-sep">|</span>
            <span className="ju-utility-item">
              <span className="ju-utility-icon">📞</span> +251-(0)47-111-2202
            </span>
            <span className="ju-utility-sep">|</span>
            <span className="ju-utility-item">
              <span className="ju-utility-icon">🌐</span>{' '}
              <a href="https://www.ju.edu.et" target="_blank" rel="noopener noreferrer">
                www.ju.edu.et
              </a>
            </span>
          </div>

          <div className="ju-utility-right">
            {user ? (
              <>
                <span className="ju-utility-item">
                  Welcome, <strong>{user.fullName || user.username}</strong>
                </span>
                <span className="role-badge">{user.role}</span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  style={{ padding: '2px 10px', fontSize: 11.5 }}
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" style={{ color: '#FFFFFF', fontWeight: 600 }}>
                  Portal Login
                </Link>
                <span className="ju-utility-sep">|</span>
                <Link to="/register" style={{ color: '#ffd700', fontWeight: 700 }}>
                  Student Register
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tier 2 — Main JU Navbar (#16599f) */}
      <header className="ju-navbar">
        <div className="container ju-navbar-inner">
          <Link to="/" className="ju-brand" onClick={closeAll}>
            <JuLogo height={44} />
            <div className="ju-brand-text">
              <span className="ju-brand-title">JIMMA UNIVERSITY</span>
              <span className="ju-brand-sub">JIMMA UNIVERSITY LIBRARY (JIT LMS)</span>
            </div>
          </Link>

          <button
            type="button"
            className="ju-mobile-toggle"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((o) => !o)}
          >
            ☰
          </button>

          <nav aria-label="Primary Navigation">
            <ul className={`ju-nav-list ${mobileOpen ? 'mobile-open' : ''}`}>
              {/* PUBLIC NAVIGATION */}
              {!user && (
                <>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/"
                      end
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      HOME
                    </NavLink>
                  </li>

                  <li className={`ju-nav-item ${openMenu === 'about' ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="ju-nav-link"
                      onClick={() => toggleMenu('about')}
                    >
                      ABOUT US ▾
                    </button>
                    <ul className="ju-dropdown">
                      {ABOUT_LINKS.map((item) => (
                        <li key={item.label}>
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={closeAll}
                          >
                            {item.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>

                  <li className={`ju-nav-item ${openMenu === 'colleges' ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="ju-nav-link"
                      onClick={() => toggleMenu('colleges')}
                    >
                      COLLEGES &amp; INSTITUTES ▾
                    </button>
                    <ul className="ju-dropdown">
                      {COLLEGE_LINKS.map((item) => (
                        <li key={item.label}>
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={closeAll}
                          >
                            {item.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>

                  <li className={`ju-nav-item ${openMenu === 'eres' ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="ju-nav-link"
                      onClick={() => toggleMenu('eres')}
                    >
                      E-RESOURCE ▾
                    </button>
                    <ul className="ju-dropdown">
                      {E_RESOURCE_LINKS.map((item) => (
                        <li key={item.label}>
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={closeAll}
                          >
                            {item.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>

                  <li className="ju-nav-item">
                    <NavLink
                      to={opacTarget}
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      OPAC
                    </NavLink>
                  </li>

                  <li className="ju-nav-item">
                    <Link to="/login" className="ju-nav-cta" onClick={closeAll}>
                      PORTAL LOGIN
                    </Link>
                  </li>
                </>
              )}

              {/* STUDENT / ACADEMIC STAFF PORTAL NAVIGATION */}
              {user && (user.role === 'student' || user.role === 'staff') && (
                <>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/"
                      end
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      HOME
                    </NavLink>
                  </li>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/student/search"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      OPAC / CATALOG
                    </NavLink>
                  </li>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/my-account"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      MY ACCOUNT
                    </NavLink>
                  </li>
                  <li className={`ju-nav-item ${openMenu === 'colleges' ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="ju-nav-link"
                      onClick={() => toggleMenu('colleges')}
                    >
                      COLLEGES ▾
                    </button>
                    <ul className="ju-dropdown ju-dropdown-right">
                      {COLLEGE_LINKS.map((item) => (
                        <li key={item.label}>
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={closeAll}
                          >
                            {item.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>
                  <li className={`ju-nav-item ${openMenu === 'eres' ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="ju-nav-link"
                      onClick={() => toggleMenu('eres')}
                    >
                      E-RESOURCE ▾
                    </button>
                    <ul className="ju-dropdown ju-dropdown-right">
                      {E_RESOURCE_LINKS.map((item) => (
                        <li key={item.label}>
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={closeAll}
                          >
                            {item.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>
                </>
              )}

              {/* LIBRARIAN PORTAL NAVIGATION */}
              {user && user.role === 'librarian' && (
                <>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/librarian/dashboard"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      DASHBOARD
                    </NavLink>
                  </li>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/librarian/circulation"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      BORROW / RETURN
                    </NavLink>
                  </li>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/librarian/catalog"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      CATALOG MGMT
                    </NavLink>
                  </li>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/librarian/members"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      MEMBERS
                      {pendingCount > 0 && <span className="ju-nav-badge">{pendingCount}</span>}
                    </NavLink>
                  </li>
                  <li className="ju-nav-item">
                    <NavLink
                      to="/librarian/reports"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      REPORTS
                    </NavLink>
                  </li>
                </>
              )}

              {/* SYSTEM ADMINISTRATOR PORTAL NAVIGATION */}
              {user && user.role === 'admin' && (
                <>
                  <li className={`ju-nav-item ${openMenu === 'admin' ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="ju-nav-link"
                      onClick={() => toggleMenu('admin')}
                    >
                      ADMIN PORTAL ▾
                    </button>
                    <ul className="ju-dropdown">
                      <li>
                        <NavLink to="/admin/users" onClick={closeAll}>
                          User Management
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/admin/config" onClick={closeAll}>
                          System Configuration
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/admin/backups" onClick={closeAll}>
                          Backup &amp; Recovery
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/admin/logs" onClick={closeAll}>
                          Monitoring &amp; Logs
                        </NavLink>
                      </li>
                    </ul>
                  </li>

                  <li className={`ju-nav-item ${openMenu === 'lib' ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="ju-nav-link"
                      onClick={() => toggleMenu('lib')}
                    >
                      LIBRARY OPS ▾
                      {pendingCount > 0 && <span className="ju-nav-badge">{pendingCount}</span>}
                    </button>
                    <ul className="ju-dropdown">
                      <li>
                        <NavLink to="/librarian/dashboard" onClick={closeAll}>
                          Librarian Dashboard
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/librarian/circulation" onClick={closeAll}>
                          Borrow / Return Desk
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/librarian/catalog" onClick={closeAll}>
                          Catalog Management
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/librarian/members" onClick={closeAll}>
                          <span>Member Management</span>
                          {pendingCount > 0 && (
                            <span className="ju-nav-badge">{pendingCount}</span>
                          )}
                        </NavLink>
                      </li>
                      <li>
                        <NavLink to="/librarian/reports" onClick={closeAll}>
                          Operational Reports
                        </NavLink>
                      </li>
                    </ul>
                  </li>

                  <li className="ju-nav-item">
                    <NavLink
                      to="/student/search"
                      className={({ isActive }) => `ju-nav-link ${isActive ? 'active' : ''}`}
                      onClick={closeAll}
                    >
                      OPAC
                    </NavLink>
                  </li>
                </>
              )}
            </ul>
          </nav>
        </div>
      </header>

      <main className={fullWidth ? 'main-content-full' : 'main-content'}>{children}</main>

      <Footer />
    </div>
  );
}
