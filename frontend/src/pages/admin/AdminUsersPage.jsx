import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

const EMPTY_FORM = {
  role: 'librarian',
  username: '',
  password: '',
  email: '',
  department: 'Circulation & Reference',
  employmentDate: new Date().toISOString().slice(0, 10),
  accessLevel: 'Full',
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadUsers = async () => {
    setError('');
    try {
      const data = await api.get('/admin/users');
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/admin/users', form);
      setMessage('Staff/Admin account created successfully.');
      setModalOpen(false);
      setForm(EMPTY_FORM);
      await loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (userId, username) => {
    setError('');
    setMessage('');
    if (!window.confirm(`Delete account "${username}"?`)) return;
    try {
      await api.del(`/admin/users/${userId}`);
      setMessage(`Account "${username}" deleted.`);
      await loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>System User Management (UC-13)</h1>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setError('');
            setModalOpen(true);
          }}
        >
          + Create Librarian / Admin
        </button>
      </div>

      {error && !modalOpen && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>User ID</th>
                <th>Role ID</th>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th>Details</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.userId}>
                  <td>{u.userId}</td>
                  <td>{u.staffId || u.adminId || '—'}</td>
                  <td>{u.username}</td>
                  <td>{u.email}</td>
                  <td>
                    <span className="badge badge-active">{u.role}</span>
                  </td>
                  <td>{u.department || (u.accessLevel ? `Access: ${u.accessLevel}` : '—')}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDelete(u.userId, u.username)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2 style={{ marginTop: 0 }}>Create Librarian / Admin Account</h2>
            {error && <div className="alert alert-error">{error}</div>}
            <form onSubmit={handleCreate}>
              <div className="form-group">
                <label>Role</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <option value="librarian">Librarian</option>
                  <option value="admin">System Administrator</option>
                </select>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Username</label>
                  <input
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Password</label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    minLength={6}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>
              {form.role === 'librarian' ? (
                <div className="form-row">
                  <div className="form-group">
                    <label>Department</label>
                    <input
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Employment Date</label>
                    <input
                      type="date"
                      value={form.employmentDate}
                      onChange={(e) => setForm({ ...form, employmentDate: e.target.value })}
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="form-group">
                  <label>Access Level</label>
                  <select
                    value={form.accessLevel}
                    onChange={(e) => setForm({ ...form, accessLevel: e.target.value })}
                  >
                    <option value="Full">Full</option>
                    <option value="Limited">Limited</option>
                  </select>
                </div>
              )}
              <div className="actions-inline" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
