import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function AdminLogsPage() {
  const [health, setHealth] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  const loadLogs = async () => {
    setError('');
    try {
      const data = await api.get('/admin/logs?limit=50');
      setHealth(data.health);
      setLogs(data.logs || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>System Monitoring &amp; Notification Logs (UC-15)</h1>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadLogs}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {health && (
        <div className="grid-4">
          <div className="stat-card">
            <div className="stat-label">System Status</div>
            <div style={{ marginTop: 8 }}>
              <span className="badge badge-healthy">{health.status}</span>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Database</div>
            <div className="stat-value" style={{ fontSize: 22 }}>
              {health.database}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Users / Books</div>
            <div className="stat-value" style={{ fontSize: 22 }}>
              {health.total_users} / {health.total_books}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Open Loans / Alerts</div>
            <div className="stat-value" style={{ fontSize: 22 }}>
              {health.open_loans} / {health.total_notifications}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Recent Observer Notification &amp; Audit Records</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Recipient</th>
                <th>Subject</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {new Date(entry.sentAt).toLocaleString()}
                  </td>
                  <td>
                    <code>{entry.type}</code>
                  </td>
                  <td>{entry.recipientEmail}</td>
                  <td>{entry.subject}</td>
                  <td className="muted">{entry.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
