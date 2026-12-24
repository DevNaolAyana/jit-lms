import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

const TABS = [
  'PendingActivation',
  'Active',
  'Suspended',
  'Rejected',
  'Inactive',
];

export default function MemberManagePage() {
  const [statusTab, setStatusTab] = useState('PendingActivation');
  const [members, setMembers] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadMembers = async (status = statusTab) => {
    setError('');
    try {
      const [listData, pendingData] = await Promise.all([
        api.get(`/members?status=${status}`),
        api.get('/members?status=PendingActivation'),
      ]);
      setMembers(listData.members || []);
      setPendingCount(pendingData.members?.length || 0);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadMembers(statusTab);
  }, [statusTab]);

  const performAction = async (memberId, action, body) => {
    setError('');
    setMessage('');
    try {
      const data = await api.patch(`/members/${memberId}/${action}`, body);
      setMessage(data.message);
      await loadMembers(statusTab);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Member Management</h1>
      </div>

      <div className="tab-bar">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            className={`tab-btn ${statusTab === tab ? 'active' : ''}`}
            onClick={() => setStatusTab(tab)}
          >
            {tab}{' '}
            {tab === 'PendingActivation' && pendingCount > 0 ? (
              <span className="ju-nav-badge" style={{ marginLeft: 4 }}>
                {pendingCount}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        {members.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No members in <strong>{statusTab}</strong> status.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Member ID</th>
                  <th>University ID</th>
                  <th>Full Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.memberId}>
                    <td>{m.memberId}</td>
                    <td>
                      <code>{m.universityId}</code>
                    </td>
                    <td>{m.fullName}</td>
                    <td>{m.email}</td>
                    <td>{m.role}</td>
                    <td>
                      <span className={`badge badge-${m.accountStatus.toLowerCase()}`}>
                        {m.accountStatus}
                      </span>
                    </td>
                    <td>
                      <div className="actions-inline">
                        {(m.accountStatus === 'PendingActivation' ||
                          m.accountStatus === 'Suspended') && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            onClick={() => performAction(m.memberId, 'activate')}
                          >
                            Activate
                          </button>
                        )}
                        {m.accountStatus === 'PendingActivation' && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() =>
                              performAction(m.memberId, 'reject', {
                                rejectionReason: 'University ID could not be verified.',
                              })
                            }
                          >
                            Reject
                          </button>
                        )}
                        {m.accountStatus === 'Active' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => performAction(m.memberId, 'suspend')}
                            >
                              Suspend
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => performAction(m.memberId, 'deactivate')}
                            >
                              Deactivate
                            </button>
                          </>
                        )}
                      </div>
                    </td>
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
