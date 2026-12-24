import React, { useRef, useState } from 'react';
import { api } from '../../api/client';

export default function CirculationDeskPage() {
  const [tab, setTab] = useState('borrow');
  const bookInputRef = useRef(null);

  const [memberId, setMemberId] = useState('');
  const [bookQuery, setBookQuery] = useState('');
  const [borrowingType, setBorrowingType] = useState('Stack');
  const [stackDays, setStackDays] = useState(15);

  const [memberPreview, setMemberPreview] = useState(null);
  const [bookPreview, setBookPreview] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [returnInput, setReturnInput] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const lookupMember = async (idValue) => {
    const id = idValue.trim();
    if (!id) {
      setMemberPreview(null);
      return;
    }
    try {
      const data = await api.get(`/members/${id}`);
      setMemberPreview(data.member);
    } catch (_err) {
      setMemberPreview(null);
    }
  };

  const lookupBook = async (val) => {
    const trimmed = val.trim();
    if (!trimmed) {
      setBookPreview(null);
      return null;
    }
    try {
      if (/^BK\d{6}$/.test(trimmed)) {
        const data = await api.get(`/catalog/${trimmed}`);
        setBookPreview(data.book);
        return data.book;
      }
      const data = await api.get(
        `/catalog/search?accessionNumber=${encodeURIComponent(trimmed)}&limit=1`
      );
      const found = data.books?.[0] || null;
      setBookPreview(found);
      return found;
    } catch (_err) {
      setBookPreview(null);
      return null;
    }
  };

  const handleMemberKeyDown = async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      await lookupMember(memberId);
      bookInputRef.current?.focus();
    }
  };

  const handleBorrowSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setReceipt(null);
    setSubmitting(true);
    try {
      const book = bookPreview || (await lookupBook(bookQuery));
      if (!book) {
        throw new Error('Book not found. Enter a valid Book ID (BKXXXXXX) or Accession Number.');
      }

      const payload = {
        memberId: memberId.trim(),
        bookId: book.bookId,
        borrowingType,
        ...(borrowingType === 'Stack' ? { stackDays: Number(stackDays) } : {}),
      };

      const data = await api.post('/loans/borrow', payload);
      setReceipt({ type: 'BORROW', loan: data.loan });
      setMessage(data.message);
      setBookQuery('');
      setBookPreview(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setReceipt(null);
    setSubmitting(true);
    try {
      const trimmed = returnInput.trim();
      const body = /^BK\d{6}$/.test(trimmed)
        ? { bookId: trimmed }
        : { accessionNumber: trimmed };
      const data = await api.put('/loans/return', body);
      setReceipt({
        type: 'RETURN',
        loan: data.loan,
        bookStatus: data.bookStatus,
        notifiedReservation: data.notifiedReservation,
      });
      setMessage(data.message);
      setReturnInput('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Borrow / Return Circulation Desk</h1>
      </div>

      <div className="tab-bar">
        <button
          type="button"
          className={`tab-btn ${tab === 'borrow' ? 'active' : ''}`}
          onClick={() => {
            setTab('borrow');
            setError('');
            setMessage('');
          }}
        >
          Borrow Book (UC-06)
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'return' ? 'active' : ''}`}
          onClick={() => {
            setTab('return');
            setError('');
            setMessage('');
          }}
        >
          Return Book (UC-07)
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {tab === 'borrow' ? (
        <div className="card">
          <form onSubmit={handleBorrowSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="memberId">Member ID (press Enter to scan book)</label>
                <input
                  id="memberId"
                  type="text"
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  onKeyDown={handleMemberKeyDown}
                  onBlur={() => lookupMember(memberId)}
                  placeholder="e.g., MEM00001"
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label htmlFor="bookQuery">Book ID or Accession Barcode</label>
                <input
                  id="bookQuery"
                  ref={bookInputRef}
                  type="text"
                  value={bookQuery}
                  onChange={(e) => setBookQuery(e.target.value)}
                  onBlur={() => lookupBook(bookQuery)}
                  placeholder="e.g., BK000001 or ACC-2026-0001"
                  required
                />
              </div>
            </div>

            {(memberPreview || bookPreview) && (
              <div className="grid-2" style={{ marginBottom: 14 }}>
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <strong>Member Preview:</strong>{' '}
                  {memberPreview ? (
                    <>
                      {memberPreview.fullName} ({memberPreview.universityId}) —{' '}
                      <span
                        className={`badge badge-${memberPreview.accountStatus.toLowerCase()}`}
                      >
                        {memberPreview.accountStatus}
                      </span>
                    </>
                  ) : (
                    'Enter a valid Member ID'
                  )}
                </div>
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <strong>Book Preview:</strong>{' '}
                  {bookPreview ? (
                    <>
                      {bookPreview.title} ({bookPreview.accessionNumber}) —{' '}
                      <span className={`badge badge-${bookPreview.status.toLowerCase()}`}>
                        {bookPreview.status}
                      </span>
                    </>
                  ) : (
                    'Enter a valid Book ID or Accession Number'
                  )}
                </div>
              </div>
            )}

            <div>
              <label>Borrowing Type</label>
              <div className="radio-group">
                <label className="radio-option">
                  <input
                    type="radio"
                    name="borrowingType"
                    value="Standard"
                    checked={borrowingType === 'Standard'}
                    onChange={(e) => setBorrowingType(e.target.value)}
                  />
                  Standard (2 hours, in-library)
                </label>
                <label className="radio-option">
                  <input
                    type="radio"
                    name="borrowingType"
                    value="Stack"
                    checked={borrowingType === 'Stack'}
                    onChange={(e) => setBorrowingType(e.target.value)}
                  />
                  Stack (15–30 days)
                </label>
              </div>
            </div>

            {borrowingType === 'Stack' && (
              <div className="form-group" style={{ maxWidth: 200 }}>
                <label htmlFor="stackDays">Stack Duration (days)</label>
                <input
                  id="stackDays"
                  type="number"
                  min={15}
                  max={30}
                  value={stackDays}
                  onChange={(e) => setStackDays(e.target.value)}
                  required
                />
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Processing...' : 'Confirm Checkout'}
            </button>
          </form>
        </div>
      ) : (
        <div className="card">
          <form onSubmit={handleReturnSubmit} className="form-row">
            <div className="form-group" style={{ flex: 2 }}>
              <label htmlFor="returnInput">Book ID or Accession Number</label>
              <input
                id="returnInput"
                type="text"
                value={returnInput}
                onChange={(e) => setReturnInput(e.target.value)}
                placeholder="Scan barcode or enter BK000004 / ACC-2026-0004"
                required
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="btn btn-success"
              style={{ marginBottom: 12 }}
              disabled={submitting}
            >
              {submitting ? 'Returning...' : 'Process Return'}
            </button>
          </form>
        </div>
      )}

      {receipt && (
        <div className="card" style={{ borderLeft: '4px solid #146c2e' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0 }}>
              Transaction Receipt ({receipt.type})
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => window.print()}
            >
              Print Receipt
            </button>
          </div>
          <p>
            <strong>Loan ID:</strong> {receipt.loan.loanId}
          </p>
          <p>
            <strong>Member:</strong> {receipt.loan.memberName} ({receipt.loan.memberId})
          </p>
          <p>
            <strong>Book:</strong> {receipt.loan.bookTitle} ({receipt.loan.bookId})
          </p>
          <p>
            <strong>Borrowing Type:</strong> {receipt.loan.borrowingType}
          </p>
          <p>
            <strong>Due Date:</strong> {new Date(receipt.loan.dueDate).toLocaleString()}
          </p>
          {receipt.type === 'RETURN' && (
            <>
              <p>
                <strong>Updated Book Status:</strong>{' '}
                <span className={`badge badge-${receipt.bookStatus.toLowerCase()}`}>
                  {receipt.bookStatus}
                </span>
              </p>
              {receipt.notifiedReservation && (
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  Next member in queue notified:{' '}
                  <strong>
                    {receipt.notifiedReservation.memberName} (
                    {receipt.notifiedReservation.memberId})
                  </strong>{' '}
                  — 24-hour hold until{' '}
                  {new Date(receipt.notifiedReservation.expiresAt).toLocaleString()}.
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
