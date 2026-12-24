import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

export default function BookDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [book, setBook] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState(false);

  const loadBook = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get(`/catalog/${id}`);
      setBook(data.book);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBook();
  }, [id]);

  const handleReserve = async () => {
    setError('');
    setMessage('');
    setReserving(true);
    try {
      const data = await api.post('/reservations', { bookId: book.bookId });
      setMessage(
        `Reservation confirmed! Your FIFO queue position is #${data.reservation.queuePosition}.`
      );
      await loadBook();
    } catch (err) {
      setError(err.message);
    } finally {
      setReserving(false);
    }
  };

  if (loading) return <div className="alert alert-info">Loading book details...</div>;
  if (!book) {
    return (
      <div className="card">
        <div className="alert alert-error">{error || 'Book not found.'}</div>
        <Link to="/catalog" className="btn btn-secondary">
          Back to Catalog
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>{book.title}</h1>
        <Link to="/catalog" className="btn btn-secondary btn-sm">
          ← Back to Catalog
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <div className="grid-2">
          <div>
            <div className="book-cover" style={{ height: 180, fontSize: 18 }}>
              {book.title}
            </div>
          </div>
          <div>
            <p>
              <strong>Book ID:</strong> {book.bookId}
            </p>
            <p>
              <strong>Author:</strong> {book.author}
            </p>
            <p>
              <strong>ISBN-13:</strong> {book.isbn}
            </p>
            <p>
              <strong>Publisher:</strong> {book.publisher || 'N/A'}
            </p>
            <p>
              <strong>Publication Year:</strong> {book.publicationYear}
            </p>
            <p>
              <strong>Subject:</strong> {book.subject || 'General'}
            </p>
            <p>
              <strong>Accession Number:</strong> {book.accessionNumber}
            </p>
            <p>
              <strong>Location:</strong> {book.location || 'Main Library'}
            </p>
            <p>
              <strong>Borrowing Type:</strong> {book.borrowingType} (
              {book.borrowingType === 'Standard' ? '2 hours in-library' : '15–30 days'})
            </p>
            <p>
              <strong>Status:</strong>{' '}
              <span className={`badge badge-${book.status.toLowerCase()}`}>{book.status}</span>
            </p>
          </div>
        </div>

        <hr style={{ border: 0, borderTop: '1px solid var(--color-border)', margin: '18px 0' }} />

        {book.status === 'Available' && (
          <div className="alert alert-info" style={{ marginBottom: 0 }}>
            <strong>Borrow in Person:</strong> This book is currently available. Please present
            your university ID card and accession number <code>{book.accessionNumber}</code> at
            the circulation desk to check it out.
          </div>
        )}

        {(book.status === 'Borrowed' || book.status === 'Reserved') &&
          (user?.role === 'student' || user?.role === 'staff') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <span className="muted">
                This book is currently {book.status.toLowerCase()}. You can join the FIFO
                reservation wait queue (24-hour hold window upon return).
              </span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleReserve}
                disabled={reserving || user.accountStatus !== 'Active'}
              >
                {reserving ? 'Placing Reservation...' : 'Reserve Book'}
              </button>
            </div>
          )}

        {book.status === 'UnderMaintenance' && (
          <div className="alert alert-info" style={{ marginBottom: 0 }}>
            This item is currently under maintenance and temporarily unavailable for borrowing
            or reservation.
          </div>
        )}
      </div>
    </div>
  );
}
