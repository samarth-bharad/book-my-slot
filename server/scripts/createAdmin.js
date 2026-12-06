import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import mysql from 'mysql2/promise'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Load environment variables from server root .env
dotenv.config({ path: path.resolve(__dirname, '../.env') })

async function createAdmin() {
  console.log('\n======================================================')
  console.log('🛡️  Book My Slot – Secure Admin Account Setup')
  console.log('======================================================\n')

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'book_my_slot_db',
  })

  try {
    // 1. Check if an admin account already exists
    const [existingAdmins] = await connection.query(
      `SELECT id, full_name, email, created_at FROM users WHERE role = 'admin'`
    )

    const args = process.argv.slice(2)
    const isForce = args.includes('--force')

    if (existingAdmins.length > 0 && !isForce) {
      console.log(`ℹ️  Admin account already exists in database:`)
      existingAdmins.forEach((adm) => {
        console.log(`   - ID: ${adm.id} | Email: ${adm.email} | Name: ${adm.full_name}`)
      })
      console.log(`\nTo create another admin, run with --force flag.`)
      await connection.end()
      return
    }

    // 2. Read admin details from CLI args or ENV
    // Syntax: node createAdmin.js <email> <password> [fullName] [phone]
    const cleanArgs = args.filter((a) => !a.startsWith('--'))
    const email = cleanArgs[0] || process.env.ADMIN_EMAIL || 'admin@bookmyslot.com'
    const password = cleanArgs[1] || process.env.ADMIN_PASSWORD || 'Admin@BMS2026!'
    const fullName = cleanArgs[2] || process.env.ADMIN_NAME || 'System Administrator'
    const phone = cleanArgs[3] || process.env.ADMIN_PHONE || '9999999999'

    if (!password || password.length < 6) {
      console.error('❌ Error: Admin password must be at least 6 characters.')
      process.exit(1)
    }

    // 3. Hash password with bcrypt
    const salt = await bcrypt.genSalt(10)
    const passwordHash = await bcrypt.hash(password, salt)

    // 4. Check if user with this email already exists
    const [existingUser] = await connection.query(
      'SELECT id, role FROM users WHERE email = ?',
      [email]
    )

    if (existingUser.length > 0) {
      // Update existing user to admin role
      await connection.query(
        `UPDATE users SET 
           full_name = ?,
           password_hash = ?,
           phone = ?,
           role = 'admin',
           is_active = TRUE,
           updated_at = NOW()
         WHERE id = ?`,
        [fullName, passwordHash, phone, existingUser[0].id]
      )
      console.log(`✅ Existing user updated to Administrator:`)
      console.log(`   ID:        ${existingUser[0].id}`)
      console.log(`   Email:     ${email}`)
      console.log(`   Full Name: ${fullName}`)
      console.log(`   Role:      admin`)
    } else {
      // Insert new admin user
      const [insertResult] = await connection.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, 'admin', TRUE)`,
        [fullName, email, phone, passwordHash]
      )
      console.log(`✅ Administrator account created successfully:`)
      console.log(`   ID:        ${insertResult.insertId}`)
      console.log(`   Email:     ${email}`)
      console.log(`   Full Name: ${fullName}`)
      console.log(`   Role:      admin`)
    }

    console.log(`\n🔒 Admin setup complete. You can now sign in at /login.\n`)
  } catch (error) {
    console.error('❌ Admin setup failed:', error.message)
    process.exit(1)
  } finally {
    await connection.end()
  }
}

createAdmin()
