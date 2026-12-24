import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

const EMPTY_FORM = {
  isbn: '',
  title: '',
  author: '',
  subject: '',
  publisher: '',
  publicationYear: new Date().getFullYear(),
  accessionNumber: '',
  location: '',
  borrowingType: 'Stack',
};

export default function CatalogManagePage() {
  const [books, setBooks] = useState([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadBooks = async (query = search) => {
    setError('');
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (query.trim()) params.set('query', query.trim());
      const data = await api.get(`/catalog/search?${params.toString()}`);
      setBooks(data.books || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadBooks('');
  }, []);

  const openAddModal = () => {
    setEditingBook(null);
    setForm(EMPTY_FORM);
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (book) => {
    setEditingBook(book);
    setForm({
      isbn: book.isbn,
      title: book.title,
      author: book.author,
      subject: book.subject || '',
      publisher: book.publisher || '',
      publicationYear: book.publicationYear,
      accessionNumber: book.accessionNumber,
      location: book.location || '',
      borrowingType: book.borrowingType,
    });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const payload = {
        ...form,
        publicationYear: Number(form.publicationYear),
      };
      if (editingBook) {
        await api.put(`/catalog/${editingBook.bookId}`, payload);
        setMessage('Book updated successfully.');
      } else {
        await api.post('/catalog', payload);
        setMessage('Book added to catalog.');
      }
      setModalOpen(false);
      await loadBooks();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleMaintenance = async (book) => {
    setError('');
    setMessage('');
    const nextStatus = book.status === 'UnderMaintenance' ? 'Available' : 'UnderMaintenance';
    try {
      await api.patch(`/catalog/${book.bookId}/status`, { status: nextStatus });
      setMessage(`${book.bookId} marked as ${nextStatus}.`);
      await loadBooks();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Catalog Management</h1>
        <button type="button" className="btn btn-primary" onClick={openAddModal}>
          + Add New Book
        </button>
      </div>

      {error && !modalOpen && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <form
          className="form-row"
          onSubmit={(e) => {
            e.preventDefault();
            loadBooks(search);
          }}
        >
          <div className="form-group" style={{ flex: 2 }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, author, subject, or accession number..."
            />
          </div>
          <button type="submit" className="btn btn-secondary" style={{ marginBottom: 12 }}>
            Filter
          </button>
        </form>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Book ID</th>
                <th>Title</th>
                <th>Author</th>
                <th>Accession</th>
                <th>Year</th>
                <th>Type</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {books.map((book) => (
                <tr key={book.bookId}>
                  <td>{book.bookId}</td>
                  <td>{book.title}</td>
                  <td>{book.author}</td>
                  <td>{book.accessionNumber}</td>
                  <td>{book.publicationYear}</td>
                  <td>{book.borrowingType}</td>
                  <td>
                    <span className={`badge badge-${book.status.toLowerCase()}`}>
                      {book.status}
                    </span>
                  </td>
                  <td>
                    <div className="actions-inline">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openEditModal(book)}
                      >
                        Edit
                      </button>
                      {(book.status === 'Available' ||
                        book.status === 'UnderMaintenance') && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleToggleMaintenance(book)}
                        >
                          {book.status === 'UnderMaintenance'
                            ? 'Mark Available'
                            : 'Maintenance'}
                        </button>
                      )}
                    </div>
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
            <h2 style={{ marginTop: 0 }}>
              {editingBook ? `Edit Book (${editingBook.bookId})` : 'Add New Book'}
            </h2>
            {error && <div className="alert alert-error">{error}</div>}
            <form onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>ISBN-13</label>
                  <input
                    value={form.isbn}
                    onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                    placeholder="13 numeric digits"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Accession Number</label>
                  <input
                    value={form.accessionNumber}
                    onChange={(e) => setForm({ ...form, accessionNumber: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Title</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Author(s)</label>
                <input
                  value={form.author}
                  onChange={(e) => setForm({ ...form, author: e.target.value })}
                  required
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Subject</label>
                  <input
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Publisher</label>
                  <input
                    value={form.publisher}
                    onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Publication Year</label>
                  <input
                    type="number"
                    min={1800}
                    max={new Date().getFullYear()}
                    value={form.publicationYear}
                    onChange={(e) => setForm({ ...form, publicationYear: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Borrowing Type</label>
                  <select
                    value={form.borrowingType}
                    onChange={(e) => setForm({ ...form, borrowingType: e.target.value })}
                  >
                    <option value="Stack">Stack (15–30 days)</option>
                    <option value="Standard">Standard (2 hours)</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Shelf Location</label>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </div>
              <div className="actions-inline" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingBook ? 'Save Changes' : 'Add Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
