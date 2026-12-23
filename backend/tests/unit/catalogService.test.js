const CatalogService = require('../../src/services/CatalogService');
const { getMaxPublicationYear } = require('../../src/utils/validators');

function createMockRepo(overrides = {}) {
  return {
    findById: jest.fn(),
    findByIsbn: jest.fn().mockResolvedValue(null),
    findByAccessionNumber: jest.fn().mockResolvedValue(null),
    search: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateStatus: jest.fn(),
    ...overrides,
  };
}

const makeBookRow = (overrides = {}) => ({
  book_id: 'BK000010',
  isbn: '9780135957059',
  title: 'The Pragmatic Programmer',
  author: 'David Thomas, Andrew Hunt',
  subject: 'Software Engineering',
  publisher: 'Addison-Wesley',
  publication_year: 2019,
  accession_number: 'ACC-TEST-0010',
  location: 'Main Library - Shelf C1',
  status: 'Available',
  borrowing_type: 'Stack',
  created_at: new Date('2026-01-01T00:00:00Z'),
  updated_at: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

describe('CatalogService unit tests', () => {
  const currentYear = getMaxPublicationYear();

  describe('getBookById & checkAvailability', () => {
    test('returns formatted book and availability for existing book', async () => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(makeBookRow({ status: 'Available' })),
      });
      const service = new CatalogService(repo);

      const book = await service.getBookById('BK000010');
      expect(book.bookId).toBe('BK000010');
      expect(book.publicationYear).toBe(2019);

      const avail = await service.checkAvailability('BK000010');
      expect(avail).toEqual({
        bookId: 'BK000010',
        status: 'Available',
        isAvailable: true,
      });
    });

    test('reports isAvailable: false when book is Borrowed', async () => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(makeBookRow({ status: 'Borrowed' })),
      });
      const service = new CatalogService(repo);

      await expect(service.checkAvailability('BK000010')).resolves.toEqual({
        bookId: 'BK000010',
        status: 'Borrowed',
        isAvailable: false,
      });
    });

    test('throws 404 when book is not found', async () => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(null),
      });
      const service = new CatalogService(repo);

      await expect(service.getBookById('BK999999')).rejects.toMatchObject({
        statusCode: 404,
      });
      await expect(service.checkAvailability('BK999999')).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe('addBook validation & duplicate detection (UC-08)', () => {
    const validPayload = {
      isbn: '9780135957059',
      title: 'The Pragmatic Programmer',
      author: 'David Thomas, Andrew Hunt',
      subject: 'Software Engineering',
      publisher: 'Addison-Wesley',
      publicationYear: 2019,
      accessionNumber: 'ACC-TEST-0010',
      location: 'Main Library - Shelf C1',
      borrowingType: 'Stack',
    };

    test('creates a valid book', async () => {
      const repo = createMockRepo({
        create: jest.fn().mockResolvedValue(makeBookRow()),
      });
      const service = new CatalogService(repo);

      const created = await service.addBook(validPayload);
      expect(repo.create).toHaveBeenCalledTimes(1);
      expect(created.bookId).toBe('BK000010');
    });

    test('enforces BVA on publicationYear (1799 rejected, 1800 and current accepted, current+1 rejected)', async () => {
      const repo = createMockRepo({
        create: jest.fn().mockImplementation((data) =>
          Promise.resolve(makeBookRow({ publication_year: data.publicationYear }))
        ),
      });
      const service = new CatalogService(repo);

      await expect(
        service.addBook({ ...validPayload, publicationYear: 1799 })
      ).rejects.toMatchObject({ statusCode: 400 });

      await expect(
        service.addBook({ ...validPayload, publicationYear: 1800 })
      ).resolves.toMatchObject({ publicationYear: 1800 });

      await expect(
        service.addBook({ ...validPayload, publicationYear: currentYear })
      ).resolves.toMatchObject({ publicationYear: currentYear });

      await expect(
        service.addBook({ ...validPayload, publicationYear: currentYear + 1 })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('rejects invalid ISBN-13, empty title/author/accession, and invalid borrowingType', async () => {
      const service = new CatalogService(createMockRepo());

      await expect(
        service.addBook({ ...validPayload, isbn: '978-0135957059' })
      ).rejects.toMatchObject({ statusCode: 400 });
      await expect(
        service.addBook({ ...validPayload, title: '   ' })
      ).rejects.toMatchObject({ statusCode: 400 });
      await expect(
        service.addBook({ ...validPayload, author: '' })
      ).rejects.toMatchObject({ statusCode: 400 });
      await expect(
        service.addBook({ ...validPayload, accessionNumber: '' })
      ).rejects.toMatchObject({ statusCode: 400 });
      await expect(
        service.addBook({ ...validPayload, borrowingType: 'Overnight' })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('rejects duplicate ISBN with 409', async () => {
      const repo = createMockRepo({
        findByIsbn: jest.fn().mockResolvedValue(makeBookRow()),
      });
      const service = new CatalogService(repo);

      await expect(service.addBook(validPayload)).rejects.toMatchObject({
        statusCode: 409,
        code: 'DUPLICATE_ISBN',
      });
      expect(repo.create).not.toHaveBeenCalled();
    });

    test('rejects duplicate accessionNumber with 409', async () => {
      const repo = createMockRepo({
        findByAccessionNumber: jest.fn().mockResolvedValue(makeBookRow()),
      });
      const service = new CatalogService(repo);

      await expect(service.addBook(validPayload)).rejects.toMatchObject({
        statusCode: 409,
        code: 'DUPLICATE_ACCESSION_NUMBER',
      });
      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe('updateBookDetails (UC-09)', () => {
    test('rejects updating ISBN or accessionNumber to a colliding record with 409', async () => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(makeBookRow({ book_id: 'BK000010' })),
        findByIsbn: jest.fn().mockResolvedValue(makeBookRow({ book_id: 'BK000011' })),
        findByAccessionNumber: jest
          .fn()
          .mockResolvedValue(makeBookRow({ book_id: 'BK000012' })),
      });
      const service = new CatalogService(repo);

      await expect(
        service.updateBookDetails('BK000010', { isbn: '9780132350884' })
      ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_ISBN' });

      await expect(
        service.updateBookDetails('BK000010', { accessionNumber: 'ACC-2026-0001' })
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'DUPLICATE_ACCESSION_NUMBER',
      });
    });

    test('validates publicationYear boundary on update', async () => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(makeBookRow()),
      });
      const service = new CatalogService(repo);

      await expect(
        service.updateBookDetails('BK000010', { publicationYear: 1799 })
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('updateBookStatus (SRS State Chart 1)', () => {
    test('allows Available -> UnderMaintenance and UnderMaintenance -> Available', async () => {
      const repo = createMockRepo({
        findById: jest
          .fn()
          .mockResolvedValueOnce(makeBookRow({ status: 'Available' }))
          .mockResolvedValueOnce(makeBookRow({ status: 'UnderMaintenance' })),
        updateStatus: jest
          .fn()
          .mockResolvedValueOnce(makeBookRow({ status: 'UnderMaintenance' }))
          .mockResolvedValueOnce(makeBookRow({ status: 'Available' })),
      });
      const service = new CatalogService(repo);

      await expect(
        service.updateBookStatus('BK000010', 'UnderMaintenance')
      ).resolves.toMatchObject({ status: 'UnderMaintenance' });

      await expect(
        service.updateBookStatus('BK000010', 'Available')
      ).resolves.toMatchObject({ status: 'Available' });
    });

    test('prevents marking a Borrowed book directly as Available without loan return', async () => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(makeBookRow({ status: 'Borrowed' })),
      });
      const service = new CatalogService(repo);

      await expect(
        service.updateBookStatus('BK000010', 'Available')
      ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
      expect(repo.updateStatus).not.toHaveBeenCalled();
    });

    test('allows Borrowed -> Available when called internally from loan return flow', async () => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(makeBookRow({ status: 'Borrowed' })),
        updateStatus: jest.fn().mockResolvedValue(makeBookRow({ status: 'Available' })),
      });
      const service = new CatalogService(repo);

      await expect(
        service.updateBookStatus('BK000010', 'Available', { fromLoanReturn: true })
      ).resolves.toMatchObject({ status: 'Available' });
    });

    test.each([
      ['Borrowed', 'UnderMaintenance'],
      ['Reserved', 'UnderMaintenance'],
      ['UnderMaintenance', 'Borrowed'],
      ['UnderMaintenance', 'Reserved'],
    ])('rejects invalid transition %s -> %s with 409', async (fromStatus, toStatus) => {
      const repo = createMockRepo({
        findById: jest.fn().mockResolvedValue(makeBookRow({ status: fromStatus })),
      });
      const service = new CatalogService(repo);

      await expect(
        service.updateBookStatus('BK000010', toStatus)
      ).rejects.toMatchObject({ statusCode: 409 });
      expect(repo.updateStatus).not.toHaveBeenCalled();
    });

    test('rejects invalid enum status value with 400', async () => {
      const service = new CatalogService(createMockRepo());
      await expect(
        service.updateBookStatus('BK000010', 'Archived')
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('searchBooks validation', () => {
    test('rejects invalid search field or publicationYear', async () => {
      const service = new CatalogService(createMockRepo());

      await expect(
        service.searchBooks({ field: 'unknownField', query: 'abc' })
      ).rejects.toMatchObject({ statusCode: 400 });

      await expect(
        service.searchBooks({ publicationYear: '1799' })
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });
});
