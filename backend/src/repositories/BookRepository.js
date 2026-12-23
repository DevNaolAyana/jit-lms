const db = require('../config/db');

const BOOK_COLUMNS = `
  book_id,
  isbn,
  title,
  author,
  subject,
  publisher,
  publication_year,
  accession_number,
  location,
  status,
  borrowing_type,
  created_at,
  updated_at
`;

const padId = (prefix, num, width) => `${prefix}${String(num).padStart(width, '0')}`;

async function generateNextBookId(client) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [1005]);
  const prefix = 'BK';
  const width = 6;
  const startIndex = prefix.length + 1;
  const result = await client.query(
    `SELECT COALESCE(MAX(SUBSTRING(book_id FROM $1::INTEGER)::INTEGER), 0) AS max_num
     FROM books
     WHERE book_id ~ $2`,
    [startIndex, `^${prefix}[0-9]{${width}}$`]
  );
  const nextNum = Number(result.rows[0].max_num) + 1;
  return padId(prefix, nextNum, width);
}

class BookRepository {
  async findById(bookId, client = db) {
    const result = await client.query(
      `SELECT ${BOOK_COLUMNS} FROM books WHERE book_id = $1`,
      [bookId]
    );
    return result.rows[0] || null;
  }

  async findByIsbn(isbn, client = db) {
    const result = await client.query(
      `SELECT ${BOOK_COLUMNS} FROM books WHERE isbn = $1`,
      [isbn]
    );
    return result.rows[0] || null;
  }

  async findByAccessionNumber(accessionNumber, client = db) {
    const result = await client.query(
      `SELECT ${BOOK_COLUMNS} FROM books WHERE accession_number = $1`,
      [accessionNumber]
    );
    return result.rows[0] || null;
  }

  /**
   * Unified catalog search supporting:
   *  - criteria.title
   *  - criteria.author
   *  - criteria.subject (keyword match across subject, title, author, publisher)
   *  - criteria.accessionNumber
   *  - criteria.publicationYear
   *  - criteria.field + criteria.query (Design Section 5.3.2)
   *  - criteria.query (general keyword fallback)
   *  - criteria.status filter
   *  - pagination: criteria.page, criteria.limit
   */
  async search(criteria = {}) {
    const conditions = [];
    const params = [];
    const addParam = (value) => {
      params.push(value);
      return `$${params.length}`;
    };

    const {
      field,
      query,
      title,
      author,
      subject,
      accessionNumber,
      publicationYear,
      status,
      page = 1,
      limit = 20,
    } = criteria;

    const effectiveTitle =
      title ?? (field === 'title' ? query : undefined);
    const effectiveAuthor =
      author ?? (field === 'author' ? query : undefined);
    const effectiveSubject =
      subject ?? (field === 'subject' ? query : undefined);
    const effectiveAccession =
      accessionNumber ?? (field === 'accessionNumber' ? query : undefined);
    const effectiveYear =
      publicationYear ?? (field === 'publicationYear' ? query : undefined);

    if (effectiveTitle !== undefined && effectiveTitle !== '') {
      const p = addParam(`%${effectiveTitle}%`);
      conditions.push(`title ILIKE ${p}`);
    }

    if (effectiveAuthor !== undefined && effectiveAuthor !== '') {
      const p = addParam(`%${effectiveAuthor}%`);
      conditions.push(`author ILIKE ${p}`);
    }

    if (effectiveSubject !== undefined && effectiveSubject !== '') {
      const p = addParam(`%${effectiveSubject}%`);
      conditions.push(
        `(COALESCE(subject, '') ILIKE ${p} OR title ILIKE ${p} OR author ILIKE ${p} OR COALESCE(publisher, '') ILIKE ${p})`
      );
    }

    if (effectiveAccession !== undefined && effectiveAccession !== '') {
      const p = addParam(`%${effectiveAccession}%`);
      conditions.push(`accession_number ILIKE ${p}`);
    }

    if (effectiveYear !== undefined && effectiveYear !== '') {
      const p = addParam(Number(effectiveYear));
      conditions.push(`publication_year = ${p}`);
    }

    // Free-text query with no field specified
    if (!field && query !== undefined && query !== '') {
      const p = addParam(`%${query}%`);
      conditions.push(
        `(title ILIKE ${p} OR author ILIKE ${p} OR COALESCE(subject, '') ILIKE ${p} OR COALESCE(publisher, '') ILIKE ${p} OR accession_number ILIKE ${p})`
      );
    }

    if (status !== undefined && status !== '') {
      const p = addParam(status);
      conditions.push(`status = ${p}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(
      `SELECT COUNT(*)::INTEGER AS total FROM books ${whereClause}`,
      params
    );
    const total = countResult.rows[0].total;

    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const limitParam = addParam(safeLimit);
    const offsetParam = addParam(offset);

    const rowsResult = await db.query(
      `SELECT ${BOOK_COLUMNS}
       FROM books
       ${whereClause}
       ORDER BY title ASC, book_id ASC
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      params
    );

    return {
      rows: rowsResult.rows,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async create(bookData) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const bookId = await generateNextBookId(client);
      const result = await client.query(
        `INSERT INTO books (
           book_id,
           isbn,
           title,
           author,
           subject,
           publisher,
           publication_year,
           accession_number,
           location,
           status,
           borrowing_type
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING ${BOOK_COLUMNS}`,
        [
          bookId,
          bookData.isbn,
          bookData.title,
          bookData.author,
          bookData.subject || null,
          bookData.publisher || null,
          bookData.publicationYear,
          bookData.accessionNumber,
          bookData.location || null,
          bookData.status || 'Available',
          bookData.borrowingType,
        ]
      );

      await client.query('COMMIT');
      return result.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async update(bookId, data) {
    const fieldMap = {
      isbn: 'isbn',
      title: 'title',
      author: 'author',
      subject: 'subject',
      publisher: 'publisher',
      publicationYear: 'publication_year',
      accessionNumber: 'accession_number',
      location: 'location',
      borrowingType: 'borrowing_type',
    };

    const setClauses = [];
    const params = [];

    for (const [key, column] of Object.entries(fieldMap)) {
      if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined) {
        params.push(data[key]);
        setClauses.push(`${column} = $${params.length}`);
      }
    }

    if (setClauses.length === 0) {
      return this.findById(bookId);
    }

    params.push(bookId);
    const result = await db.query(
      `UPDATE books
       SET ${setClauses.join(', ')},
           updated_at = NOW()
       WHERE book_id = $${params.length}
       RETURNING ${BOOK_COLUMNS}`,
      params
    );

    return result.rows[0] || null;
  }

  async updateStatus(bookId, status, client = db) {
    const result = await client.query(
      `UPDATE books
       SET status = $1,
           updated_at = NOW()
       WHERE book_id = $2
       RETURNING ${BOOK_COLUMNS}`,
      [status, bookId]
    );
    return result.rows[0] || null;
  }
}

module.exports = new BookRepository();
module.exports.BookRepository = BookRepository;
