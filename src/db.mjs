import pg from 'pg';

export function database(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 12, statement_timeout: 15000, connectionTimeoutMillis: 5000 });
  async function transaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  return { pool, transaction };
}
