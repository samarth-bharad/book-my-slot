import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

/**
 * Checks if database credentials have been configured in environment variables.
 */
export const isDbConfigured = () => {
  return Boolean(
    process.env.DB_HOST &&
    process.env.DB_USER &&
    process.env.DB_NAME &&
    process.env.DB_PASSWORD !== undefined
  )
}

// Create connection pool configuration
const poolConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'book_my_slot_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
}

// Initialize pool instance
export const pool = mysql.createPool(poolConfig)

/**
 * Checks database connectivity gracefully without throwing fatal errors.
 * This allows the server and health-check endpoint to run smoothly even before MySQL is set up.
 *
 * @returns {Promise<{ status: string, message: string }>}
 */
export async function checkDbStatus() {
  if (!isDbConfigured()) {
    return {
      status: 'unconfigured',
      message: 'Database credentials not yet configured in .env file.',
    }
  }

  try {
    const connection = await pool.getConnection()
    await connection.ping()
    connection.release()
    return {
      status: 'connected',
      message: 'Successfully connected to MySQL database pool.',
    }
  } catch (error) {
    return {
      status: 'disconnected',
      message: `MySQL connection failed: ${error.message}`,
    }
  }
}

export default pool
