import pool from '../config/db.js'

async function verifyDatabase() {
  console.log('\n======================================================')
  console.log('🔍 Verifying MySQL Schema & Table Constraints')
  console.log('======================================================')

  const connection = await pool.getConnection()
  const dbName = process.env.DB_NAME || 'book_my_slot_db'

  try {
    // 1. Verify Tables & Storage Engines
    const [tableInfo] = await connection.query(
      `SELECT TABLE_NAME, ENGINE, TABLE_COLLATION, TABLE_ROWS
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_NAME`,
      [dbName]
    )

    console.log(`\n📊 Tables in [${dbName}]:`)
    console.table(tableInfo)

    // 2. Verify Foreign Keys
    const [foreignKeys] = await connection.query(
      `SELECT 
         TABLE_NAME, 
         COLUMN_NAME, 
         CONSTRAINT_NAME, 
         REFERENCED_TABLE_NAME, 
         REFERENCED_COLUMN_NAME
       FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL
       ORDER BY TABLE_NAME, CONSTRAINT_NAME`,
      [dbName]
    )

    console.log('\n🔗 Foreign Key Relationships:')
    console.table(foreignKeys)

    // 3. Verify Unique Constraints (for concurrency / double-booking prevention)
    const [uniqueKeys] = await connection.query(
      `SELECT 
         TABLE_NAME, 
         NON_UNIQUE, 
         INDEX_NAME, 
         SEQ_IN_INDEX, 
         COLUMN_NAME
       FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = ? AND NON_UNIQUE = 0
       ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`,
      [dbName]
    )

    console.log('\n🛡️ Unique Constraints (Double-Booking & Integrity Protection):')
    console.table(uniqueKeys)

    console.log('======================================================\n')
  } catch (err) {
    console.error('❌ Verification failed:', err.message)
    process.exitCode = 1
  } finally {
    connection.release()
    await pool.end()
  }
}

verifyDatabase()
