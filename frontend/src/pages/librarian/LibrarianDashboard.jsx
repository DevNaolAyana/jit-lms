import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';

export default function LibrarianDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/reports/circulation')
      .then((data) => setStats(data.stats))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Librarian Dashboard</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-4">
        <div className="stat-card">
          <div className="stat-label">Today&apos;s Borrows</div>
          <div className="stat-value">{stats ? stats.todaysBorrows : '—'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Loans</div>
          <div className="stat-value">{stats ? stats.activeLoans : '—'}</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-label">Pending Activations</div>
          <div className="stat-value">{stats ? stats.pendingActivations : '—'}</div>
        </div>
        <div className="stat-card danger">
          <div className="stat-label">Overdue Items</div>
          <div className="stat-value">{stats ? stats.overdueCount : '—'}</div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Quick Actions</h2>
        <div className="actions-inline">
          <Link to="/librarian/circulation" className="btn btn-primary">
            Borrow / Return Desk
          </Link>
          <Link to="/librarian/catalog" className="btn btn-secondary">
            Manage Catalog
          </Link>
          <Link to="/librarian/members" className="btn btn-secondary">
            Pending Member Activations
          </Link>
          <Link to="/librarian/reports" className="btn btn-secondary">
            Generate Reports
          </Link>
        </div>
      </div>
    </div>
  );
}
