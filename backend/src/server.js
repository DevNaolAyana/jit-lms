const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');
const { testConnection } = require('./config/db');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    const dbInfo = await testConnection();
    console.log(`Connected to PostgreSQL database: ${dbInfo.database}`);
  } catch (err) {
    console.warn(`Database connection check failed: ${err.message}`);
  }

  app.listen(PORT, () => {
    console.log(`JIT LMS backend listening on port ${PORT}`);
  });
}

startServer();
