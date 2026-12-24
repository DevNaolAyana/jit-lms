import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

const EDITABLE_KEYS = [
  'max_borrowing_limit',
  'stack_loan_default_days',
  'reservation_hold_hours',
  'overdue_grace_period_days',
];

const LABELS = {
  max_borrowing_limit: 'Max Active Borrowing Limit (books)',
  stack_loan_default_days: 'Default Stack Loan Duration (15–30 days)',
  reservation_hold_hours: 'Reservation Hold Window (hours)',
  overdue_grace_period_days: 'Overdue Grace Period (days)',
};

export default function AdminConfigPage() {
  const [values, setValues] = useState({});
  const [meta, setMeta] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadConfig = async () => {
    setError('');
    try {
      const data = await api.get('/admin/config');
      const items = data.config || [];
      setMeta(items);
      const map = {};
      items.forEach((item) => {
        if (EDITABLE_KEYS.includes(item.key)) map[item.key] = item.value;
      });
      setValues(map);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const payload = {};
      EDITABLE_KEYS.forEach((k) => {
        if (values[k] !== undefined) payload[k] = Number(values[k]);
      });
      await api.put('/admin/config', payload);
      setMessage('System configuration updated successfully.');
      await loadConfig();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>System Configuration (UC-12)</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <form onSubmit={handleSave}>
          <div className="grid-2">
            {EDITABLE_KEYS.map((key) => (
              <div className="form-group" key={key}>
                <label htmlFor={key}>{LABELS[key]}</label>
                <input
                  id={key}
                  type="number"
                  min={key === 'stack_loan_default_days' ? 15 : 1}
                  max={key === 'stack_loan_default_days' ? 30 : 365}
                  value={values[key] ?? ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                  required
                />
              </div>
            ))}
          </div>
          <button type="submit" className="btn btn-primary">
            Save Policy Settings
          </button>
        </form>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>All Stored Policy Parameters</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Key</th>
                <th>Value</th>
                <th>Description</th>
                <th>Last Updated</th>
              </tr>
            </thead>
            <tbody>
              {meta.map((item) => (
                <tr key={item.key}>
                  <td>
                    <code>{item.key}</code>
                  </td>
                  <td>
                    <strong>{item.value}</strong>
                  </td>
                  <td>{item.description || '—'}</td>
                  <td>{new Date(item.updatedAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
