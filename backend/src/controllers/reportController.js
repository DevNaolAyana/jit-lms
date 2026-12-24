const reportService = require('../services/ReportService');

const getCirculationStats = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const stats = await reportService.getCirculationStats(startDate || null, endDate || null);
    return res.status(200).json({ stats });
  } catch (err) {
    return next(err);
  }
};

const getPopularBooks = async (req, res, next) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const books = await reportService.getPopularBooks(limit);
    return res.status(200).json({ books });
  } catch (err) {
    return next(err);
  }
};

const getOverdueItems = async (_req, res, next) => {
  try {
    const items = await reportService.getOverdueItems();
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
};

const getUserActivity = async (req, res, next) => {
  try {
    const activity = await reportService.getUserActivity(req.params.memberId);
    return res.status(200).json({ activity });
  } catch (err) {
    return next(err);
  }
};

const exportCsv = async (req, res, next) => {
  try {
    const { type = 'circulation', startDate, endDate } = req.query;
    const { filename, csv } = await reportService.exportReportCsv(
      type,
      startDate || null,
      endDate || null
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getCirculationStats,
  getPopularBooks,
  getOverdueItems,
  getUserActivity,
  exportCsv,
};
