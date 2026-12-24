import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

export default function MyAccountPage() {
  const { user } = useAuth();
  const [loans, setLoans] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAccount = async () => {
    setLoading(true);
    setError('');
    try {
      const [loanData, resData] = await Promise.all([
        api.get('/loans/my'),
        api.get('/reservations/my'),
      ]);
      setLoans(loanData.loans || []);
      setReservations(resData.reservations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccount();
  }, []);

  const handleRenew = async (loanId) => {
    setError('');
    setMessage('');
    try {
      await api.put(`/loans/${loanId}/renew`);
      setMessage('Loan renewed successfully.');
      await loadAccount();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCancelReservation = async (reservationId) => {
    setError('');
    setMessage('');
    try {
      await api.del(`/reservations/${reservationId}`);
      setMessage('Reservation cancelled.');
      await loadAccount();
    } catch (err) {
      setError(err.message);
    }
  };

  const activeLoans = loans.filter((l) => !l.returnDate);
  const pastLoans = loans.filter((l) => l.returnDate);

  return (
    <div>
      <div className="page-header">
        <h1>My Library Account</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Member Profile</h2>
        <div className="grid-3">
          <div>
            <div className="muted">Full Name</div>
            <strong>{user?.fullName}</strong>
          </div>
          <div>
            <div className="muted">Member ID</div>
            <strong>{user?.memberId}</strong>
          </div>
          <div>
            <div className="muted">University ID</div>
            <strong>{user?.universityId}</strong>
          </div>
          <div>
            <div className="muted">Email</div>
            <strong>{user?.email}</strong>
          </div>
          <div>
            <div className="muted">Account Status</div>
            <span className={`badge badge-${String(user?.accountStatus || '').toLowerCase()}`}>
              {user?.accountStatus}
            </span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="alert alert-info">Loading loans and reservations...</div>
      ) : (
        <>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Active Loans ({activeLoans.length})</h2>
            {activeLoans.length === 0 ? (
              <p className="muted">You have no currently borrowed items.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Loan ID</th>
                      <th>Book Title</th>
                      <th>Type</th>
                      <th>Due Date</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeLoans.map((loan) => {
                      const isOverdue = new Date(loan.dueDate) < new Date();
                      return (
                        <tr key={loan.loanId}>
                          <td>{loan.loanId}</td>
                          <td>{loan.bookTitle}</td>
                          <td>{loan.borrowingType}</td>
                          <td className={isOverdue ? 'overdue-text' : ''}>
                            {new Date(loan.dueDate).toLocaleString()}
                            {isOverdue ? ' (OVERDUE)' : ''}
                          </td>
                          <td>
                            <span className={`badge badge-${loan.status.toLowerCase()}`}>
                              {loan.status}
                            </span>
                          </td>
                          <td>
                            {loan.status === 'Active' && !isOverdue ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleRenew(loan.loanId)}
                              >
                                Request Renewal
                              </button>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Reservations ({reservations.length})</h2>
            {reservations.length === 0 ? (
              <p className="muted">You have no reservations.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Reservation ID</th>
                      <th>Book Title</th>
                      <th>Queue Position</th>
                      <th>Status</th>
                      <th>Hold Expires</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reservations.map((r) => (
                      <tr key={r.reservationId}>
                        <td>{r.reservationId}</td>
                        <td>{r.bookTitle}</td>
                        <td>#{r.queuePosition}</td>
                        <td>
                          <span className={`badge badge-${r.status.toLowerCase()}`}>
                            {r.status}
                          </span>
                        </td>
                        <td>
                          {r.expiresAt ? new Date(r.expiresAt).toLocaleString() : '—'}
                        </td>
                        <td>
                          {r.status === 'Pending' || r.status === 'Active' ? (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleCancelReservation(r.reservationId)}
                            >
                              Cancel Reservation
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {pastLoans.length > 0 && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Borrowing History</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Loan ID</th>
                      <th>Book Title</th>
                      <th>Borrowed</th>
                      <th>Returned</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pastLoans.map((loan) => (
                      <tr key={loan.loanId}>
                        <td>{loan.loanId}</td>
                        <td>{loan.bookTitle}</td>
                        <td>{new Date(loan.borrowDate).toLocaleDateString()}</td>
                        <td>{new Date(loan.returnDate).toLocaleDateString()}</td>
                        <td>
                          <span className={`badge badge-${loan.status.toLowerCase()}`}>
                            {loan.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
