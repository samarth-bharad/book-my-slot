import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import pool from '../config/db.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/**
 * Splits an SQL file into individual executable queries.
 * Correctly handles comments and whitespace.
 */
function parseSqlStatements(sqlContent) {
  return sqlContent
    // Remove multi-line comments
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // Remove single-line comments
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('--'))
    .join('\n')
    // Split by semicolons
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0)
}

/**
 * Migration runner: applies pending migrations in alphabetical order.
 */
async function runMigrations() {
  console.log('\n======================================================')
  console.log('🔄 Running Book My Slot Database Migrations')
  console.log('======================================================')

  const connection = await pool.getConnection()

  try {
    // 1. Create schema_migrations tracking table if it doesn't exist
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_migration_name (migration_name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `)

    // 2. Fetch already applied migrations
    const [appliedRows] = await connection.query(
      'SELECT migration_name FROM schema_migrations'
    )
    const appliedSet = new Set(appliedRows.map((r) => r.migration_name))

    // 3. Read migration files
    const migrationsDir = path.join(__dirname, 'migrations')
    const files = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort()

    if (files.length === 0) {
      console.log('⚠️ No migration files found in database/migrations/')
      return
    }

    let appliedCount = 0

    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`⏩ [Skipping] ${file} (already applied)`)
        continue
      }

      console.log(`⏳ [Applying] ${file}...`)
      const filePath = path.join(migrationsDir, file)
      const sqlContent = fs.readFileSync(filePath, 'utf-8')
      const statements = parseSqlStatements(sqlContent)

      // Execute statements sequentially inside a transaction
      await connection.beginTransaction()

      try {
        for (const statement of statements) {
          await connection.query(statement)
        }

        await connection.query(
          'INSERT INTO schema_migrations (migration_name) VALUES (?)',
          [file]
        )

        await connection.commit()
        appliedCount++
        console.log(`✅ [Applied ] ${file} (${statements.length} statements executed)`)
      } catch (err) {
        await connection.rollback()
        console.error(`❌ [Error in ${file}]:`, err.message)
        throw err
      }
    }

    console.log('\n------------------------------------------------------')
    console.log(`🎉 Migrations complete. Newly applied: ${appliedCount} file(s).`)
    console.log('------------------------------------------------------')

    // 4. Verification: List all tables in current database
    const [tables] = await connection.query('SHOW FULL TABLES WHERE Table_type = "BASE TABLE"')
    const dbName = process.env.DB_NAME || 'book_my_slot_db'
    const tableKey = `Tables_in_${dbName}`

    console.log('\n📋 Current Database Tables:')
    for (const row of tables) {
      const tableName = row[tableKey] || Object.values(row)[0]
      const [[countResult]] = await connection.query(`SELECT COUNT(*) as count FROM \`${tableName}\``)
      console.log(`   - ${tableName.padEnd(20)} (rows: ${countResult.count})`)
    }

    console.log('======================================================\n')
  } catch (error) {
    console.error('\n❌ Migration failed:', error.message)
    process.exitCode = 1
  } finally {
    connection.release()
    await pool.end()
  }
}

runMigrations()
