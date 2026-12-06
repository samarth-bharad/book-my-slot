import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import path from 'path'
import readline from 'readline'
import { fileURLToPath } from 'url'
import mysql from 'mysql2/promise'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Load environment variables from server root .env
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const TARGET_ADMIN_EMAIL = 'admin@bookmyslot.com'

/**
 * Securely prompts for input in the terminal with asterisk masking if TTY is supported.
 */
function promptSecret(promptText) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      process.stdout.write(promptText)
      let input = ''
      process.stdin.setRawMode(true)
      process.stdin.resume()
      process.stdin.setEncoding('utf8')

      const onData = (char) => {
        if (char === '\n' || char === '\r' || char === '\u0004') {
          process.stdin.setRawMode(false)
          process.stdin.pause()
          process.stdin.removeListener('data', onData)
          process.stdout.write('\n')
          resolve(input)
        } else if (char === '\u0003') {
          // Handle Ctrl+C gracefully
          process.stdin.setRawMode(false)
          process.stdin.pause()
          process.stdout.write('\n')
          process.exit(1)
        } else if (char === '\u0008' || char === '\x7f') {
          // Handle backspace
          if (input.length > 0) {
            input = input.slice(0, -1)
            process.stdout.write('\b \b')
          }
        } else {
          input += char
          process.stdout.write('*')
        }
      }

      process.stdin.on('data', onData)
    } else {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      })
      rl.question(promptText, (answer) => {
        rl.close()
        resolve(answer)
      })
    }
  })
}

async function resetAdminPassword() {
  console.log('\n======================================================')
  console.log('🔑  Book My Slot – Admin Password Reset Utility')
  console.log('======================================================\n')

  let connection = null

  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'book_my_slot_db',
    })

    // 1. Find existing admin account using admin@bookmyslot.com
    const [existing] = await connection.query(
      `SELECT id, full_name, email, role, is_active 
       FROM users 
       WHERE email = ? AND role = 'admin'`,
      [TARGET_ADMIN_EMAIL]
    )

    if (existing.length === 0) {
      console.error(`❌ Error: No admin account found with email: ${TARGET_ADMIN_EMAIL}`)
      console.error(`   Please verify your database or initialize the admin account first.`)
      process.exitCode = 1
      return
    }

    const adminUser = existing[0]
    console.log(`👤 Target Admin Found:`)
    console.log(`   - ID:        ${adminUser.id}`)
    console.log(`   - Full Name: ${adminUser.full_name}`)
    console.log(`   - Email:     ${adminUser.email}`)
    console.log(`   - Role:      ${adminUser.role}\n`)

    // 2. Prompt for new password in terminal
    const newPassword = await promptSecret(`Enter new password for ${TARGET_ADMIN_EMAIL} (min 8 chars): `)

    // 3. Validate password length (minimum 8 characters)
    if (!newPassword || newPassword.length < 8) {
      console.error('\n❌ Error: Password must be at least 8 characters long.')
      process.exitCode = 1
      return
    }

    // 4. Prompt for confirmation
    const confirmPassword = await promptSecret('Confirm new password: ')

    if (newPassword !== confirmPassword) {
      console.error('\n❌ Error: Passwords do not match. Password reset aborted.')
      process.exitCode = 1
      return
    }

    // 5. Hash password using bcryptjs and salt rounds 10
    const salt = await bcrypt.genSalt(10)
    const passwordHash = await bcrypt.hash(newPassword, salt)

    // 6. Update only the existing admin account's password using a parameterized SQL query
    const [updateResult] = await connection.query(
      `UPDATE users 
       SET password_hash = ?, updated_at = NOW() 
       WHERE id = ? AND email = ? AND role = 'admin'`,
      [passwordHash, adminUser.id, TARGET_ADMIN_EMAIL]
    )

    if (updateResult.affectedRows === 1) {
      console.log(`\n✅ Password successfully updated for admin account: ${TARGET_ADMIN_EMAIL}`)
      console.log(`🔒 The new password has been securely hashed with bcrypt (10 rounds).`)
      console.log(`🌐 You can now sign in at http://localhost:5173/login\n`)
    } else {
      console.error('\n❌ Error: Could not update the admin password.')
      process.exitCode = 1
    }
  } catch (error) {
    console.error('\n❌ Unexpected error during password reset:', error.message)
    process.exitCode = 1
  } finally {
    // 7. Properly close the database connection
    if (connection) {
      await connection.end()
    }
  }
}

resetAdminPassword()
