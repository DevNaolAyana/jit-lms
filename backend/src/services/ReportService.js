const defaultReportRepository = require('../repositories/ReportRepository');
const AppError = require('../utils/AppError');

const escapeCsvField = (value) => {
  if (value === null || value === undefined) return '';
  const str = value instanceof Date ? value.toISOString() : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toCsv = (headers, rows) => {
  const headerLine = headers.map(escapeCsvField).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvField).join(','));
  return [headerLine, ...dataLines].join('\r\n');
};

class ReportService {
  constructor(reportRepository = defaultReportRepository) {
    this.reportRepository = reportRepository;
  }

  async getCirculationStats(startDate = null, endDate = null) {
    if (startDate && Number.isNaN(new Date(startDate).getTime())) {
      throw new AppError('Invalid startDate parameter.', 400, 'INVALID_DATE');
    }
    if (endDate && Number.isNaN(new Date(endDate).getTime())) {
      throw new AppError('Invalid endDate parameter.', 400, 'INVALID_DATE');
    }
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      throw new AppError('startDate cannot be after endDate.', 400, 'INVALID_DATE_RANGE');
    }

    return this.reportRepository.aggregateCirculation(startDate, endDate);
  }

  async getPopularBooks(limit = 10) {
    return this.reportRepository.getTopBooks(limit);
  }

  async getOverdueItems() {
    return this.reportRepository.getOverdueLoans();
  }

  async getUserActivity(memberID) {
    const activity = await this.reportRepository.getMemberActivity(memberID);
    if (!activity) {
      throw new AppError('Member account not found.', 404, 'MEMBER_NOT_FOUND');
    }
    return activity;
  }

  async exportReportCsv(type = 'circulation', startDate = null, endDate = null) {
    switch (type) {
      case 'circulation': {
        const stats = await this.getCirculationStats(startDate, endDate);
        const rows = [
          ['Total Borrows', stats.totalBorrows],
          ['Total Returns', stats.totalReturns],
          ["Today's Borrows", stats.todaysBorrows],
          ['Active Loans', stats.activeLoans],
          ['Overdue Count', stats.overdueCount],
          ['Pending Activations', stats.pendingActivations],
        ];
        return {
          filename: 'jit-lms-circulation-report.csv',
          csv: toCsv(['Metric', 'Value'], rows),
        };
      }
      case 'popular-books': {
        const books = await this.getPopularBooks(50);
        const rows = books.map((b) => [
          b.bookId,
          b.title,
          b.author,
          b.isbn,
          b.accessionNumber,
          b.status,
          b.borrowingType,
          b.borrowCount,
        ]);
        return {
          filename: 'jit-lms-popular-books.csv',
          csv: toCsv(
            [
              'Book ID',
              'Title',
              'Author',
              'ISBN',
              'Accession Number',
              'Status',
              'Borrowing Type',
              'Borrow Count',
            ],
            rows
          ),
        };
      }
      case 'overdue': {
        const items = await this.getOverdueItems();
        const rows = items.map((i) => [
          i.loanId,
          i.memberId,
          i.universityId,
          i.memberName,
          i.bookTitle,
          i.accessionNumber,
          i.dueDate,
          i.daysOverdue,
          i.status,
        ]);
        return {
          filename: 'jit-lms-overdue-items.csv',
          csv: toCsv(
            [
              'Loan ID',
              'Member ID',
              'University ID',
              'Member Name',
              'Book Title',
              'Accession Number',
              'Due Date',
              'Days Overdue',
              'Status',
            ],
            rows
          ),
        };
      }
      default:
        throw new AppError(
          "Invalid report export type. Allowed: 'circulation', 'popular-books', 'overdue'.",
          400,
          'INVALID_REPORT_TYPE'
        );
    }
  }
}

module.exports = new ReportService();
module.exports.ReportService = ReportService;
module.exports.toCsv = toCsv;
