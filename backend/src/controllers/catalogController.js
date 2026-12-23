const CatalogService = require('../services/CatalogService');

const catalogService = new CatalogService();

const searchBooks = async (req, res, next) => {
  try {
    const criteria = {
      field: req.query.field,
      query: req.query.query,
      title: req.query.title,
      author: req.query.author,
      subject: req.query.subject,
      accessionNumber: req.query.accessionNumber,
      publicationYear: req.query.publicationYear,
      status: req.query.status,
      page: req.query.page,
      limit: req.query.limit,
    };
    const result = await catalogService.searchBooks(criteria);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
};

const getBookById = async (req, res, next) => {
  try {
    const book = await catalogService.getBookById(req.params.id);
    const availability = await catalogService.checkAvailability(req.params.id);
    return res.status(200).json({ book, availability });
  } catch (err) {
    return next(err);
  }
};

const addBook = async (req, res, next) => {
  try {
    const body = req.body || {};
    const book = await catalogService.addBook({
      isbn: body.isbn ?? body.ISBN,
      title: body.title,
      author: body.author,
      subject: body.subject,
      publisher: body.publisher,
      publicationYear: body.publicationYear ?? body.publication_year,
      accessionNumber: body.accessionNumber ?? body.accession_number,
      location: body.location,
      status: body.status,
      borrowingType: body.borrowingType ?? body.borrowing_type,
    });
    return res.status(201).json({
      message: 'Book added to catalog successfully.',
      book,
    });
  } catch (err) {
    return next(err);
  }
};

const updateBookDetails = async (req, res, next) => {
  try {
    const body = req.body || {};
    const updateData = {};

    if (body.isbn !== undefined || body.ISBN !== undefined) {
      updateData.isbn = body.isbn ?? body.ISBN;
    }
    if (body.title !== undefined) updateData.title = body.title;
    if (body.author !== undefined) updateData.author = body.author;
    if (body.subject !== undefined) updateData.subject = body.subject;
    if (body.publisher !== undefined) updateData.publisher = body.publisher;
    if (body.location !== undefined) updateData.location = body.location;
    if (body.publicationYear !== undefined || body.publication_year !== undefined) {
      updateData.publicationYear = body.publicationYear ?? body.publication_year;
    }
    if (body.accessionNumber !== undefined || body.accession_number !== undefined) {
      updateData.accessionNumber = body.accessionNumber ?? body.accession_number;
    }
    if (body.borrowingType !== undefined || body.borrowing_type !== undefined) {
      updateData.borrowingType = body.borrowingType ?? body.borrowing_type;
    }

    const book = await catalogService.updateBookDetails(req.params.id, updateData);
    return res.status(200).json({
      message: 'Book details updated successfully.',
      book,
    });
  } catch (err) {
    return next(err);
  }
};

const updateBookStatus = async (req, res, next) => {
  try {
    const { status } = req.body || {};
    const book = await catalogService.updateBookStatus(req.params.id, status);
    return res.status(200).json({
      message: 'Book status updated successfully.',
      book,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  searchBooks,
  getBookById,
  addBook,
  updateBookDetails,
  updateBookStatus,
};
