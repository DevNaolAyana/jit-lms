import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import JuLogo from '../components/JuLogo';

export default function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    universityID: '',
    fullName: '',
    username: '',
    email: '',
    phoneNumber: '',
    password: '',
    role: 'student',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const data = await register(form);
      setSuccess(
        data.message ||
          'Your registration is pending librarian activation. You will be notified by email.'
      );
      setForm({
        universityID: '',
        fullName: '',
        username: '',
        email: '',
        phoneNumber: '',
        password: '',
        role: 'student',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-section">
      <div className="auth-card" style={{ maxWidth: 540 }}>
        <div className="auth-card-header">
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <JuLogo height={56} />
          </div>
          <h1>JIMMA UNIVERSITY</h1>
          <p>STUDENT &amp; STAFF SELF-REGISTRATION</p>
        </div>

        <div className="auth-card-body">
          <div className="auth-tabs">
            <Link to="/login" className="auth-tab">
              Login
            </Link>
            <Link to="/register" className="auth-tab active">
              Register
            </Link>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="universityID">University ID (JU/XXXX/YY)</label>
              <input
                id="universityID"
                name="universityID"
                type="text"
                value={form.universityID}
                onChange={handleChange}
                placeholder="e.g., JU/0771/16"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="fullName">Full Name</label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                value={form.fullName}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="username">Username</label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  value={form.username}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="role">Member Role</label>
                <select id="role" name="role" value={form.role} onChange={handleChange}>
                  <option value="student">Student</option>
                  <option value="staff">Academic Staff</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="name@jit.ju.edu.et"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="phoneNumber">Phone Number</label>
                <input
                  id="phoneNumber"
                  name="phoneNumber"
                  type="text"
                  value={form.phoneNumber}
                  onChange={handleChange}
                  placeholder="+251911000000"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                minLength={6}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 8 }}
              disabled={submitting}
            >
              {submitting ? 'Submitting...' : 'Submit Registration'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
