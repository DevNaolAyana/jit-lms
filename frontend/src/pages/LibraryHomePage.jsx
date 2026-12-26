import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LibraryHomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchField, setSearchField] = useState('title');
  const [searchQuery, setSearchQuery] = useState('');

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) {
      params.set('field', searchField);
      params.set('query', searchQuery.trim());
    }
    const target = `/student/search${params.toString() ? `?${params.toString()}` : ''}`;
    navigate(user ? target : '/login');
  };

  return (
    <div>
      {/* Hero Banner */}
      <section className="ju-hero">
        <div className="container">
          <div className="ju-hero-content">
            <span className="ju-hero-kicker">Jimma Institute of Technology • JULS</span>
            <h1>Jimma University Library</h1>
            <p className="ju-hero-tagline">We are in the Community!</p>

            <form className="ju-hero-search" onSubmit={handleQuickSearch}>
              <select
                value={searchField}
                onChange={(e) => setSearchField(e.target.value)}
                aria-label="Search field"
              >
                <option value="title">Title</option>
                <option value="author">Author</option>
                <option value="subject">Subject</option>
                <option value="accessionNumber">Accession No.</option>
                <option value="publicationYear">Year</option>
              </select>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Quick OPAC catalog search..."
              />
              <button type="submit" className="btn btn-gold">
                Search OPAC
              </button>
            </form>

            <div className="ju-hero-ctas">
              {user ? (
                <Link
                  to={
                    user.role === 'admin'
                      ? '/admin/users'
                      : user.role === 'librarian'
                      ? '/librarian/dashboard'
                      : '/catalog'
                  }
                  className="btn btn-gold"
                >
                  Open My Portal →
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn btn-gold">
                    Sign In to Portal
                  </Link>
                  <Link to="/register" className="btn btn-outline-light">
                    Student Registration
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Overlapping JU Blue Feature Cards */}
      <section id="features" className="ju-feature-overlap">
        <div className="container">
          <div className="ju-feature-grid">
            <div className="ju-feature-card">
              <span className="ju-feature-icon" aria-hidden="true">
                🔍
              </span>
              <h3>OPAC &amp; Unified Catalog</h3>
              <p>
                Search print and digital collections by title, author, subject, accession number,
                or publication year with real-time shelf availability.
              </p>
            </div>
            <div className="ju-feature-card">
              <span className="ju-feature-icon" aria-hidden="true">
                🏛
              </span>
              <h3>Community &amp; Academic Access</h3>
              <p>
                Serving Jimma Institute of Technology (JIT) students, researchers, and academic
                staff across main, female, postgraduate, and referral libraries.
              </p>
            </div>
            <div className="ju-feature-card">
              <span className="ju-feature-icon" aria-hidden="true">
                ⇄
              </span>
              <h3>Smart Circulation &amp; Reservations</h3>
              <p>
                Streamlined barcode checkouts, Standard (2h) &amp; Stack (15–30d) loan strategies,
                and FIFO reservation queues with 24-hour hold alerts.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Motto & Historical Background */}
      <section id="about" className="ju-section ju-section-white">
        <div className="container">
          <h2 className="ju-section-title">About Jimma University Library System</h2>
          <div className="ju-section-underline" />

          <blockquote className="ju-motto-quote">
            “Creating an Informed and a Life-Long-Self-Learner Society!”
          </blockquote>

          <div className="grid-2">
            <div>
              <p>
                Established in <strong>1999</strong>, the Jimma University Library System (JULS)
                advances teaching, learning, research, and community service across Jimma
                University. At the Jimma Institute of Technology Library (JITL), our integrated
                JIT LMS bridges physical print circulation and digital academic discovery into a
                single reliable platform.
              </p>
              <p className="muted">
                Mission: Acquire, preserve, and disseminate knowledge and information to the JIT
                community to foster academic excellence in engineering, computing, research, and
                community engagement.
              </p>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <h3 style={{ marginTop: 0, color: '#0b437f' }}>Quick Portal &amp; JU Resources</h3>
              <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 2 }}>
                <li>
                  <Link to={user ? '/student/search' : '/login'}>
                    Search Unified OPAC Catalog
                  </Link>
                </li>
                <li>
                  <a href="https://ju.edu.et/jit/" target="_blank" rel="noopener noreferrer">
                    Jimma Institute of Technology (JIT)
                  </a>
                </li>
                <li>
                  <a
                    href="https://ju.edu.et/ju-library/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Official JU Library Portal
                  </a>
                </li>
                <li>
                  <a
                    href="https://ju.edu.et/academic-calendar/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    JU Academic Calendar
                  </a>
                </li>
                <li>
                  <a href="https://ju.edu.et/ict/" target="_blank" rel="noopener noreferrer">
                    ICT Development Office
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Collection Statistics Strip (#005DAA with #FFC600 numbers) */}
      <section id="stats" className="ju-stats-strip">
        <div className="container">
          <div className="ju-stats-grid">
            <div>
              <div className="ju-stat-number">44,556</div>
              <div className="ju-stat-desc">Digital Books &amp; Free E-Books</div>
            </div>
            <div>
              <div className="ju-stat-number">8,736</div>
              <div className="ju-stat-desc">Thesis/Dissertation &amp; Staff Publications</div>
            </div>
            <div>
              <div className="ju-stat-number">200,000</div>
              <div className="ju-stat-desc">Printed Books</div>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Posts & Upcoming Events */}
      <section id="events" className="ju-section">
        <div className="container">
          <h2 className="ju-section-title">Latest Posts &amp; Upcoming Events</h2>
          <div className="ju-section-underline" />

          <div className="grid-2">
            <article className="card" style={{ marginBottom: 0 }}>
              <span className="badge badge-reserved" style={{ marginBottom: 10 }}>
                Upcoming Training
              </span>
              <h3 style={{ margin: '6px 0 8px', color: '#0b437f' }}>
                Ethical Research &amp; Library Systems Workshop
              </h3>
              <p className="muted" style={{ margin: '0 0 12px' }}>
                Hands-on session covering citation management, institutional repository submission,
                and automated borrowing/reservation workflows on JIT LMS.
              </p>
              <Link to="/register" className="btn btn-primary btn-sm">
                Register Library Account
              </Link>
            </article>

            <article className="card" style={{ marginBottom: 0 }}>
              <span className="badge badge-available" style={{ marginBottom: 10 }}>
                E-Resource Update
              </span>
              <h3 style={{ margin: '6px 0 8px', color: '#0b437f' }}>
                New Subscribed Springer Journals
              </h3>
              <p className="muted" style={{ margin: '0 0 12px' }}>
                Faculty and students at Jimma Institute of Technology now have campus-wide access
                to newly subscribed Springer engineering, computing, and applied science journals.
              </p>
              <Link to="/catalog" className="btn btn-secondary btn-sm">
                Browse Catalog
              </Link>
            </article>
          </div>
        </div>
      </section>
    </div>
  );
}
