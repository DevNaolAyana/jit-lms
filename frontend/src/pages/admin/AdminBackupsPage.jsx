import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function AdminBackupsPage() {
  const [backups, setBackups] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);

  const loadBackups = async () => {
    setError('');
    try {
      const data = await api.get('/admin/backups');
      setBackups(data.backups || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadBackups();
  }, []);

  const handleTrigger = async () => {
    setError('');
    setMessage('');
    setRunning(true);
    try {
      const data = await api.post('/admin/backups/trigger');
      setMessage(`Snapshot ${data.backup.backupId} completed.`);
      await loadBackups();
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Backup &amp; Recovery (UC-14)</h1>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleTrigger}
          disabled={running}
        >
          {running ? 'Creating Snapshot...' : 'Trigger Backup Snapshot'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Backup History</h2>
        {backups.length === 0 ? (
          <p className="muted">No manual backup snapshots triggered yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Backup ID</th>
                  <th>Filename</th>
                  <th>Status</th>
                  <th>Record Counts</th>
                  <th>Created At</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((b) => (
                  <tr key={b.backupId}>
                    <td>
                      <code>{b.backupId}</code>
                    </td>
                    <td>{b.filename}</td>
                    <td>
                      <span className="badge badge-completed">{b.status}</span>
                    </td>
                    <td className="muted">
                      {b.recordCounts
                        ? `Users: ${b.recordCounts.users}, Books: ${b.recordCounts.books}, Loans: ${b.recordCounts.loans}, Res: ${b.recordCounts.reservations}`
                        : '—'}
                    </td>
                    <td>{new Date(b.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
