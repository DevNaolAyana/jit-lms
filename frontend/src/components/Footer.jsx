import React from 'react';
import JuLogo from './JuLogo';

const IMPORTANT_LINKS = [
  { label: 'Library', href: 'https://ju.edu.et/ju-library/' },
  { label: 'Admission', href: 'https://ju.edu.et/admission/' },
  {
    label: 'Application Form',
    href: 'https://ju.edu.et/application-for-graduate-admission/',
  },
  { label: 'Tuition Fee', href: 'https://ju.edu.et/tuition-fee-2/' },
  {
    label: 'Women & Youth Affairs',
    href: 'https://ju.edu.et/women-and-youth-affairs-office-2/',
  },
  { label: 'Student Union', href: 'https://ju.edu.et/student-union/' },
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

const FEATURED_LINKS = [
  { label: 'Official Website', href: 'https://www.ju.edu.et' },
  { label: 'Academic Calendar', href: 'https://ju.edu.et/academic-calendar/' },
  { label: 'ASTI Ethiopia', href: 'https://www.asti.cgiar.org/ethiopia' },
  { label: 'ICT Development Office', href: 'https://ju.edu.et/ict/' },
  { label: 'Community Radio', href: 'https://ju.edu.et/community-radio/' },
  {
    label: 'JU Legislations',
    href: 'https://ju.edu.et/plan-and-programme-budget/',
  },
  { label: 'Budget Utilization', href: 'https://ju.edu.et/budget-utilization/' },
  {
    label: 'Procurement & Property',
    href: 'https://ju.edu.et/jimma-university-procurement-property-administration-directorate-office/',
  },
  {
    label: 'Jimma Medical Center',
    href: 'https://ju.edu.et/jimma-medical-center/',
  },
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
              {/* Column 1 — JU Library & External Relations */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <JuLogo height={44} />
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 800 }}>JU Library</div>
                    <div style={{ fontSize: 11.5, color: '#ffd700', fontWeight: 600 }}>
                      External Relations &amp; Library
                    </div>
                  </div>
                </div>
                <p className="ju-footer-text">
                  <strong>Addisalem Guluma</strong>
                  <br />
                  Jimma University Library System Director
                </p>
                <p className="ju-footer-text">
                  <span style={{ color: '#ffd700' }}>📞</span> Phone No: +251 919118944
                </p>
                <p className="ju-footer-text">
                  <span style={{ color: '#ffd700' }}>📍</span> P.O. Box: 307 / 378, President
                  Building, Jimma
                </p>
                <p className="ju-footer-text">
                  <span style={{ color: '#ffd700' }}>✉</span>{' '}
                  <a href="mailto:ero@ju.edu.et" style={{ color: '#FFFFFF' }}>
                    ero@ju.edu.et
                  </a>
                </p>

                <div className="ju-footer-social" aria-label="Official Social Links">
                  <a
                    href="https://web.facebook.com/JimmaUniv/?_rdc=1&_rdr#"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ju-social-btn"
                    title="Facebook"
                  >
                    f
                  </a>
                  <a
                    href="https://x.com/JimmaUniv"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ju-social-btn"
                    title="X / Twitter"
                  >
                    X
                  </a>
                  <a
                    href="https://www.youtube.com/channel/UCtyhlHBXkxzIsS20ZPd3vow"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ju-social-btn"
                    title="YouTube"
                  >
                    ▶
                  </a>
                  <a
                    href="https://www.linkedin.com/school/jimma-university/posts/?feedView=all"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ju-social-btn"
                    title="LinkedIn"
                  >
                    in
                  </a>
                </div>
              </div>

              {/* Column 2 — Important Links */}
              <div>
                <h3 className="ju-footer-heading">Important Links</h3>
                <ul className="ju-footer-links">
                  {IMPORTANT_LINKS.map((item) => (
                    <li key={item.label}>
                      <a href={item.href} target="_blank" rel="noopener noreferrer">
                        <span className="ju-chevron">›</span>
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 3 — Colleges & Institutes */}
              <div>
                <h3 className="ju-footer-heading">Colleges &amp; Institutes</h3>
                <ul className="ju-footer-links">
                  {COLLEGE_LINKS.map((item) => (
                    <li key={item.label}>
                      <a href={item.href} target="_blank" rel="noopener noreferrer">
                        <span className="ju-chevron">›</span>
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 4 — Featured Links */}
              <div>
                <h3 className="ju-footer-heading">Featured Links</h3>
                <ul className="ju-footer-links">
                  {FEATURED_LINKS.map((item) => (
                    <li key={item.label}>
                      <a href={item.href} target="_blank" rel="noopener noreferrer">
                        <span className="ju-chevron">›</span>
                        {item.label}
                      </a>
                    </li>
                  ))}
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
