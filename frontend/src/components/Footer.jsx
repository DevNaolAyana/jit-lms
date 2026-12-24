import React from 'react';
import { Link } from 'react-router-dom';
import JuLogo from './JuLogo';

const FEATURED_LINKS = [
  { label: 'E-learning', href: 'https://ju.edu.et/', external: true },
  { label: 'Grade System', href: 'https://ju.edu.et/', external: true },
  { label: 'Resource Servers', href: 'https://ju.edu.et/', external: true },
  { label: 'JU-Mail System', href: 'https://ju.edu.et/', external: true },
  { label: 'OPAC Catalog', to: '/catalog' },
  { label: 'Member Portal', to: '/login' },
];

export default function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <footer>
        <div className="ju-footer-main">
          <div className="container">
            <div className="ju-footer-grid">
              {/* Column 1 — JU Library */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <JuLogo height={48} />
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 800 }}>JU Library</div>
                    <div style={{ fontSize: 12, color: '#FFC600', fontWeight: 600 }}>
                      Jimma University Library System
                    </div>
                  </div>
                </div>
                <p className="ju-footer-text">
                  <strong>Addisalem Guluma</strong>
                  <br />
                  Jimma University Library System Director
                </p>
                <p className="ju-footer-text">Phone No : +251 919118944</p>
                <div className="ju-footer-social" aria-label="Social Links">
                  <a
                    href="https://ju.edu.et/"
                    target="_blank"
                    rel="noreferrer"
                    className="ju-social-btn"
                    title="Facebook"
                  >
                    f
                  </a>
                  <a
                    href="https://ju.edu.et/"
                    target="_blank"
                    rel="noreferrer"
                    className="ju-social-btn"
                    title="X / Twitter"
                  >
                    X
                  </a>
                  <a
                    href="https://ju.edu.et/"
                    target="_blank"
                    rel="noreferrer"
                    className="ju-social-btn"
                    title="YouTube"
                  >
                    ▶
                  </a>
                  <a
                    href="https://ju.edu.et/"
                    target="_blank"
                    rel="noreferrer"
                    className="ju-social-btn"
                    title="LinkedIn"
                  >
                    in
                  </a>
                </div>
              </div>

              {/* Column 2 — Featured Links */}
              <div>
                <h3 className="ju-footer-heading">Featured Links</h3>
                <ul className="ju-featured-links">
                  {FEATURED_LINKS.map((item) => (
                    <li key={item.label}>
                      {item.external ? (
                        <a href={item.href} target="_blank" rel="noreferrer">
                          <span className="ju-chevron">›</span>
                          {item.label}
                        </a>
                      ) : (
                        <Link to={item.to}>
                          <span className="ju-chevron">›</span>
                          {item.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 3 — Information */}
              <div>
                <h3 className="ju-footer-heading">Information</h3>
                <ul className="ju-info-list">
                  <li>
                    <span className="ju-info-icon" aria-hidden="true">
                      📍
                    </span>
                    <span>P. O. Box: 307 Jimma University, Ethiopia.</span>
                  </li>
                  <li>
                    <span className="ju-info-icon" aria-hidden="true">
                      📞
                    </span>
                    <span>
                      +251 919118944
                      <br />
                      +251-471112119
                    </span>
                  </li>
                  <li>
                    <span className="ju-info-icon" aria-hidden="true">
                      ✉
                    </span>
                    <span>
                      <a href="mailto:ero@ju.edu.et">ero@ju.edu.et</a>
                      <br />
                      <a href="mailto:adijiiroo@gmail.com">adijiiroo@gmail.com</a>
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div className="ju-footer-bottom">
          Copyright © 2026 Jimma University. All Rights Reserved.
        </div>
      </footer>

      <button
        type="button"
        className="ju-scroll-top"
        onClick={scrollToTop}
        aria-label="Scroll to top"
        title="Back to top"
      >
        ↑
      </button>
    </>
  );
}
