const path = require('path');
const { Pool } = require('pg');
const dotenv = require('dotenv');

// Load environment variables from backend/.env regardless of cwd
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const poolConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME || 'jit_lms',
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
    };

const pool = new Pool({
  ...poolConfig,
  max: Number(process.env.DB_POOL_MAX) || 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL client error:', err.message);
});

const query = (text, params) => pool.query(text, params);

const getClient = () => pool.connect();

const testConnection = async () => {
  const result = await pool.query('SELECT NOW() AS current_time, current_database() AS database');
  return result.rows[0];
};

const closePool = () => pool.end();

module.exports = {
  pool,
  query,
  getClient,
  testConnection,
  closePool,
};
