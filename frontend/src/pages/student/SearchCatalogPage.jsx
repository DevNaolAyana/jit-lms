import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';

const STATUS_BADGE = (status) => `badge badge-${String(status || '').toLowerCase()}`;

export default function SearchCatalogPage() {
  const [searchParams] = useSearchParams();
  const [field, setField] = useState(searchParams.get('field') || 'title');
  const [query, setQuery] = useState(searchParams.get('query') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [books, setBooks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchBooks = async (targetPage = page) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (query.trim()) {
        params.set('field', field);
        params.set('query', query.trim());
      }
      if (statusFilter) params.set('status', statusFilter);
      params.set('page', String(targetPage));
      params.set('limit', '9');

      const data = await api.get(`/catalog/search?${params.toString()}`);
      setBooks(data.books || []);
      setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBooks(page);
  }, [page, statusFilter]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    fetchBooks(1);
  };

  return (
    <div>
      <div className="page-header">
        <h1>Unified Library Catalog</h1>
        <span className="muted">{pagination.total} item(s) found</span>
      </div>

      <div className="card">
        <form onSubmit={handleSearch} className="form-row">
          <div className="form-group" style={{ maxWidth: 190 }}>
            <label htmlFor="searchField">Search By</label>
            <select
              id="searchField"
              value={field}
              onChange={(e) => setField(e.target.value)}
            >
              <option value="title">Title</option>
              <option value="author">Author</option>
              <option value="subject">Subject / Keyword</option>
              <option value="accessionNumber">Accession Number</option>
              <option value="publicationYear">Publication Year</option>
            </select>
          </div>

          <div className="form-group" style={{ flex: 2 }}>
            <label htmlFor="searchQuery">Search Term</label>
            <input
              id="searchQuery"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search catalog by ${field}...`}
            />
          </div>

          <div className="form-group" style={{ maxWidth: 180 }}>
            <label htmlFor="statusFilter">Availability</label>
            <select
              id="statusFilter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="Available">Available</option>
              <option value="Borrowed">Borrowed</option>
              <option value="Reserved">Reserved</option>
              <option value="UnderMaintenance">Under Maintenance</option>
            </select>
          </div>

          <button type="submit" className="btn btn-primary" style={{ marginBottom: 12 }}>
            Search
          </button>
        </form>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading && <div className="alert alert-info">Loading catalog...</div>}

      {!loading && books.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            No books matched your search criteria. Try broadening your search.
          </p>
        </div>
      ) : (
        <div className="grid-3">
          {books.map((book) => (
            <Link
              key={book.bookId}
              to={`/catalog/${book.bookId}`}
              className="card"
              style={{ marginBottom: 0, display: 'block', color: 'inherit' }}
            >
              <div className="book-cover">{book.title}</div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{book.title}</h3>
              <p className="muted" style={{ margin: '0 0 10px' }}>
                {book.author} ({book.publicationYear})
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={STATUS_BADGE(book.status)}>{book.status}</span>
                <span className="muted">{book.borrowingType}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 20 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span className="muted" style={{ alignSelf: 'center' }}>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
