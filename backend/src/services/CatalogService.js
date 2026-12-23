const defaultBookRepository = require('../repositories/BookRepository');
const AppError = require('../utils/AppError');
const {
  MIN_PUBLICATION_YEAR,
  getMaxPublicationYear,
  isValidIsbn,
  isValidPublicationYear,
} = require('../utils/validators');

const VALID_BOOK_STATUSES = Object.freeze([
  'Available',
  'Borrowed',
  'Reserved',
  'UnderMaintenance',
]);

const VALID_BORROWING_TYPES = Object.freeze(['Standard', 'Stack']);

const VALID_SEARCH_FIELDS = Object.freeze([
  'title',
  'author',
  'subject',
  'accessionNumber',
  'publicationYear',
]);

// SRS State Chart 1 (Figure 4.9: Book Object States)
const BOOK_STATUS_TRANSITIONS = Object.freeze({
  Available: Object.freeze(['Borrowed', 'Reserved', 'UnderMaintenance']),
  Borrowed: Object.freeze(['Available', 'Reserved']),
  Reserved: Object.freeze(['Borrowed', 'Available']),
  UnderMaintenance: Object.freeze(['Available']),
});

const formatBook = (row) => {
  if (!row) return null;
  return {
    bookId: row.book_id,
    isbn: row.isbn,
    title: row.title,
    author: row.author,
    subject: row.subject,
    publisher: row.publisher,
    publicationYear: row.publication_year,
    accessionNumber: row.accession_number,
    location: row.location,
    status: row.status,
    borrowingType: row.borrowing_type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

class CatalogService {
  constructor(bookRepository = defaultBookRepository) {
    this.bookRepository = bookRepository;
  }

  async searchBooks(criteria = {}) {
    const normalized = { ...criteria };

    if (normalized.field && !VALID_SEARCH_FIELDS.includes(normalized.field)) {
      throw new AppError(
        `Invalid search field. Allowed values: ${VALID_SEARCH_FIELDS.join(', ')}.`,
        400,
        'INVALID_SEARCH_FIELD'
      );
    }

    if (normalized.status && !VALID_BOOK_STATUSES.includes(normalized.status)) {
      throw new AppError(
        `Invalid status filter. Allowed values: ${VALID_BOOK_STATUSES.join(', ')}.`,
        400,
        'INVALID_BOOK_STATUS'
      );
    }

    const rawYear =
      normalized.publicationYear ??
      (normalized.field === 'publicationYear' ? normalized.query : undefined);

    if (rawYear !== undefined && rawYear !== '') {
      const parsedYear = Number(rawYear);
      if (!Number.isInteger(parsedYear) || !isValidPublicationYear(parsedYear)) {
        throw new AppError(
          `Publication year must be an integer between ${MIN_PUBLICATION_YEAR} and ${getMaxPublicationYear()}.`,
          400,
          'INVALID_PUBLICATION_YEAR'
        );
      }
      if (normalized.field === 'publicationYear') {
        normalized.query = parsedYear;
      } else {
        normalized.publicationYear = parsedYear;
      }
    }

    const result = await this.bookRepository.search(normalized);
    const totalPages = Math.ceil(result.total / result.limit) || 1;

    return {
      books: result.rows.map(formatBook),
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages,
      },
    };
  }

  async getBookById(bookID) {
    const book = await this.bookRepository.findById(bookID);
    if (!book) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }
    return formatBook(book);
  }

  async checkAvailability(bookID) {
    const book = await this.bookRepository.findById(bookID);
    if (!book) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }
    return {
      bookId: book.book_id,
      status: book.status,
      isAvailable: book.status === 'Available',
    };
  }

  async addBook(bookData = {}) {
    const isbn = bookData.isbn ?? bookData.ISBN;
    const title = typeof bookData.title === 'string' ? bookData.title.trim() : '';
    const author = typeof bookData.author === 'string' ? bookData.author.trim() : '';
    const accessionNumber =
      typeof bookData.accessionNumber === 'string'
        ? bookData.accessionNumber.trim()
        : '';
    const borrowingType = bookData.borrowingType;
    const publicationYear = bookData.publicationYear;
    const status = bookData.status || 'Available';

    if (!isValidIsbn(isbn)) {
      throw new AppError(
        'Invalid ISBN format. Expected a 13-digit numeric ISBN.',
        400,
        'INVALID_ISBN'
      );
    }

    if (!title) {
      throw new AppError('Book title is required.', 400, 'INVALID_TITLE');
    }

    if (!author) {
      throw new AppError('Book author is required.', 400, 'INVALID_AUTHOR');
    }

    if (!isValidPublicationYear(publicationYear)) {
      throw new AppError(
        `Publication year must be an integer between ${MIN_PUBLICATION_YEAR} and ${getMaxPublicationYear()}.`,
        400,
        'INVALID_PUBLICATION_YEAR'
      );
    }

    if (!accessionNumber) {
      throw new AppError(
        'Accession number is required.',
        400,
        'INVALID_ACCESSION_NUMBER'
      );
    }

    if (!VALID_BORROWING_TYPES.includes(borrowingType)) {
      throw new AppError(
        `Invalid borrowing type. Allowed values: ${VALID_BORROWING_TYPES.join(', ')}.`,
        400,
        'INVALID_BORROWING_TYPE'
      );
    }

    if (!VALID_BOOK_STATUSES.includes(status)) {
      throw new AppError(
        `Invalid book status. Allowed values: ${VALID_BOOK_STATUSES.join(', ')}.`,
        400,
        'INVALID_BOOK_STATUS'
      );
    }

    const existingIsbn = await this.bookRepository.findByIsbn(isbn);
    if (existingIsbn) {
      throw new AppError(
        'A book with this ISBN already exists in the catalog.',
        409,
        'DUPLICATE_ISBN'
      );
    }

    const existingAccession =
      await this.bookRepository.findByAccessionNumber(accessionNumber);
    if (existingAccession) {
      throw new AppError(
        'A book with this accession number already exists in the catalog.',
        409,
        'DUPLICATE_ACCESSION_NUMBER'
      );
    }

    const created = await this.bookRepository.create({
      isbn,
      title,
      author,
      subject: typeof bookData.subject === 'string' ? bookData.subject.trim() || null : null,
      publisher:
        typeof bookData.publisher === 'string' ? bookData.publisher.trim() || null : null,
      publicationYear,
      accessionNumber,
      location:
        typeof bookData.location === 'string' ? bookData.location.trim() || null : null,
      status,
      borrowingType,
    });

    return formatBook(created);
  }

  async updateBookDetails(bookID, data = {}) {
    const existing = await this.bookRepository.findById(bookID);
    if (!existing) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }

    const updatePayload = {};

    const rawIsbn = data.isbn !== undefined ? data.isbn : data.ISBN;
    if (rawIsbn !== undefined) {
      if (!isValidIsbn(rawIsbn)) {
        throw new AppError(
          'Invalid ISBN format. Expected a 13-digit numeric ISBN.',
          400,
          'INVALID_ISBN'
        );
      }
      if (rawIsbn !== existing.isbn) {
        const collision = await this.bookRepository.findByIsbn(rawIsbn);
        if (collision && collision.book_id !== bookID) {
          throw new AppError(
            'A book with this ISBN already exists in the catalog.',
            409,
            'DUPLICATE_ISBN'
          );
        }
      }
      updatePayload.isbn = rawIsbn;
    }

    if (data.title !== undefined) {
      const title = typeof data.title === 'string' ? data.title.trim() : '';
      if (!title) {
        throw new AppError('Book title cannot be empty.', 400, 'INVALID_TITLE');
      }
      updatePayload.title = title;
    }

    if (data.author !== undefined) {
      const author = typeof data.author === 'string' ? data.author.trim() : '';
      if (!author) {
        throw new AppError('Book author cannot be empty.', 400, 'INVALID_AUTHOR');
      }
      updatePayload.author = author;
    }

    if (data.subject !== undefined) {
      updatePayload.subject =
        typeof data.subject === 'string' ? data.subject.trim() || null : null;
    }

    if (data.publisher !== undefined) {
      updatePayload.publisher =
        typeof data.publisher === 'string' ? data.publisher.trim() || null : null;
    }

    if (data.location !== undefined) {
      updatePayload.location =
        typeof data.location === 'string' ? data.location.trim() || null : null;
    }

    if (data.publicationYear !== undefined) {
      if (!isValidPublicationYear(data.publicationYear)) {
        throw new AppError(
          `Publication year must be an integer between ${MIN_PUBLICATION_YEAR} and ${getMaxPublicationYear()}.`,
          400,
          'INVALID_PUBLICATION_YEAR'
        );
      }
      updatePayload.publicationYear = data.publicationYear;
    }

    if (data.accessionNumber !== undefined) {
      const accessionNumber =
        typeof data.accessionNumber === 'string' ? data.accessionNumber.trim() : '';
      if (!accessionNumber) {
        throw new AppError(
          'Accession number cannot be empty.',
          400,
          'INVALID_ACCESSION_NUMBER'
        );
      }
      if (accessionNumber !== existing.accession_number) {
        const collision =
          await this.bookRepository.findByAccessionNumber(accessionNumber);
        if (collision && collision.book_id !== bookID) {
          throw new AppError(
            'A book with this accession number already exists in the catalog.',
            409,
            'DUPLICATE_ACCESSION_NUMBER'
          );
        }
      }
      updatePayload.accessionNumber = accessionNumber;
    }

    if (data.borrowingType !== undefined) {
      if (!VALID_BORROWING_TYPES.includes(data.borrowingType)) {
        throw new AppError(
          `Invalid borrowing type. Allowed values: ${VALID_BORROWING_TYPES.join(', ')}.`,
          400,
          'INVALID_BORROWING_TYPE'
        );
      }
      updatePayload.borrowingType = data.borrowingType;
    }

    const updated = await this.bookRepository.update(bookID, updatePayload);
    return formatBook(updated);
  }

  /**
   * Updates book status atomically while enforcing SRS State Chart 1 transitions.
   * Manual status changes cannot move a Borrowed book directly back to Available;
   * LoanService passes { fromLoanReturn: true, client } during return processing.
   */
  async updateBookStatus(bookID, status, options = {}) {
    if (!VALID_BOOK_STATUSES.includes(status)) {
      throw new AppError(
        `Invalid book status. Allowed values: ${VALID_BOOK_STATUSES.join(', ')}.`,
        400,
        'INVALID_BOOK_STATUS'
      );
    }

    const { fromLoanReturn = false, client } = options;
    const existing = await this.bookRepository.findById(bookID, client);
    if (!existing) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }

    const currentStatus = existing.status;

    if (currentStatus === 'Borrowed' && status === 'Available' && !fromLoanReturn) {
      throw new AppError(
        'Cannot mark a Borrowed book directly as Available without processing a return.',
        409,
        'INVALID_STATE_TRANSITION'
      );
    }

    const allowedNext = BOOK_STATUS_TRANSITIONS[currentStatus] || [];
    if (!allowedNext.includes(status)) {
      throw new AppError(
        `Invalid book status transition from '${currentStatus}' to '${status}'.`,
        409,
        'INVALID_STATE_TRANSITION'
      );
    }

    const updated = await this.bookRepository.updateStatus(bookID, status, client);
    return formatBook(updated);
  }
}

module.exports = CatalogService;
module.exports.VALID_BOOK_STATUSES = VALID_BOOK_STATUSES;
module.exports.VALID_BORROWING_TYPES = VALID_BORROWING_TYPES;
module.exports.BOOK_STATUS_TRANSITIONS = BOOK_STATUS_TRANSITIONS;
module.exports.formatBook = formatBook;
