import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function ReportsPage() {
  const [reportType, setReportType] = useState('circulation');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [circStats, setCircStats] = useState(null);
  const [popularBooks, setPopularBooks] = useState([]);
  const [overdueItems, setOverdueItems] = useState([]);
  const [error, setError] = useState('');

  const loadReport = async () => {
    setError('');
    try {
      if (reportType === 'circulation') {
        const params = new URLSearchParams();
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        const data = await api.get(`/reports/circulation?${params.toString()}`);
        setCircStats(data.stats);
      } else if (reportType === 'popular-books') {
        const data = await api.get('/reports/popular-books?limit=10');
        setPopularBooks(data.books || []);
      } else {
        const data = await api.get('/reports/overdue');
        setOverdueItems(data.items || []);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadReport();
  }, [reportType]);

  const handleDownloadCsv = async () => {
    setError('');
    try {
      const params = new URLSearchParams({ type: reportType });
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      await api.downloadCsv(
        `/reports/export/csv?${params.toString()}`,
        `jit-lms-${reportType}.csv`
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const maxBorrowCount = Math.max(
    1,
    ...popularBooks.map((b) => Number(b.borrowCount) || 0)
  );

  return (
    <div>
      <div className="page-header">
        <h1>Operational &amp; Statistical Reports</h1>
        <button type="button" className="btn btn-primary" onClick={handleDownloadCsv}>
          Download CSV
        </button>
      </div>

      <div className="card">
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="reportType">Report Type</label>
            <select
              id="reportType"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              <option value="circulation">Circulation Summary</option>
              <option value="popular-books">Popular Books</option>
              <option value="overdue">Overdue Items</option>
            </select>
          </div>
          {reportType === 'circulation' && (
            <>
              <div className="form-group">
                <label htmlFor="startDate">Start Date</label>
                <input
                  id="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="endDate">End Date</label>
                <input
                  id="endDate"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ marginBottom: 12 }}
                onClick={loadReport}
              >
                Apply Filter
              </button>
            </>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {reportType === 'circulation' && circStats && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Circulation Summary</h2>
          <div className="grid-3">
            <div className="stat-card">
              <div className="stat-label">Total Borrows</div>
              <div className="stat-value">{circStats.totalBorrows}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Total Returns</div>
              <div className="stat-value">{circStats.totalReturns}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Active Loans</div>
              <div className="stat-value">{circStats.activeLoans}</div>
            </div>
            <div className="stat-card warning">
              <div className="stat-label">Pending Activations</div>
              <div className="stat-value">{circStats.pendingActivations}</div>
            </div>
            <div className="stat-card danger">
              <div className="stat-label">Overdue Items</div>
              <div className="stat-value">{circStats.overdueCount}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Today&apos;s Borrows</div>
              <div className="stat-value">{circStats.todaysBorrows}</div>
            </div>
          </div>
        </div>
      )}

      {reportType === 'popular-books' && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Popular Books</h2>
          <div style={{ marginBottom: 18 }}>
            {popularBooks.map((b) => (
              <div key={b.bookId} className="bar-row">
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {b.title}
                </span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${(b.borrowCount / maxBorrowCount) * 100}%` }}
                  />
                </div>
                <strong>{b.borrowCount}</strong>
              </div>
            ))}
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Book ID</th>
                  <th>Title</th>
                  <th>Author</th>
                  <th>Accession</th>
                  <th>Status</th>
                  <th>Borrow Count</th>
                </tr>
              </thead>
              <tbody>
                {popularBooks.map((b) => (
                  <tr key={b.bookId}>
                    <td>{b.bookId}</td>
                    <td>{b.title}</td>
                    <td>{b.author}</td>
                    <td>{b.accessionNumber}</td>
                    <td>
                      <span className={`badge badge-${b.status.toLowerCase()}`}>
                        {b.status}
                      </span>
                    </td>
                    <td>{b.borrowCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reportType === 'overdue' && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Overdue Items ({overdueItems.length})</h2>
          {overdueItems.length === 0 ? (
            <p className="muted">No overdue loans at this time.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Loan ID</th>
                    <th>University ID</th>
                    <th>Member</th>
                    <th>Book Title</th>
                    <th>Accession</th>
                    <th>Due Date</th>
                    <th>Days Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {overdueItems.map((i) => (
                    <tr key={i.loanId}>
                      <td>{i.loanId}</td>
                      <td>{i.universityId}</td>
                      <td>{i.memberName}</td>
                      <td>{i.bookTitle}</td>
                      <td>{i.accessionNumber}</td>
                      <td className="overdue-text">
                        {new Date(i.dueDate).toLocaleString()}
                      </td>
                      <td className="overdue-text">{i.daysOverdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
