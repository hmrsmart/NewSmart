const { Pool } = require('pg');

const getPgConfig = () => {
  if (process.env.DATABASE_URL) {
    return { connectionString: process.env.DATABASE_URL };
  }
  const database = process.env.POSTGRESQL_DATABASE || process.env.POSRGRESQL_DATABASE;
  if (!database) {
    return null;
  }
  return {
    user: process.env.POSTGRESQL_USER || process.env.POSRGRESQL_USER,
    host: process.env.POSTGRESQL_HOST || 'localhost',
    database,
    password: process.env.POSTGRESQL_PASSWORD || process.env.POSRGRESQL_PASSWORD,
    port: Number(
      process.env.POSTGRESQL_PORT ||
      process.env.POSRGRESQL_PORTPOSRGRESQL_USER ||
      5432
    ),
  };
};

const pgConfig = getPgConfig();
const hasPostgresConfig = Boolean(pgConfig);

let pool;

if (hasPostgresConfig) {
  pool = new Pool({
    ...pgConfig,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', (err) => {
    console.error('[DB] Unexpected idle client error:', err.message);
  });
} else {
  console.warn('[AI Studio] PostgreSQL not configured — using in-memory mock pool');
  const query = (text, params, cb) => {
    const callback = typeof params === 'function' ? params : cb;
    const result = { rows: [], rowCount: 0 };
    if (typeof callback === 'function') {
      process.nextTick(() => callback(null, result));
      return;
    }
    return Promise.resolve(result);
  };
  pool = {
    query,
    connect: async () => ({ query, release: () => {} }),
    end: async () => {},
  };
}

pool.hasPostgresConfig = hasPostgresConfig;
pool.pgConfig = pgConfig;

module.exports = pool;
