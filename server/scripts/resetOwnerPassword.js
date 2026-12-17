import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import path from 'path'
import readline from 'readline'
import { Writable } from 'stream'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Load environment variables from server/.env before importing db pool
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const { default: pool } = await import('../config/db.js')

const TARGET_OWNER_EMAIL = 'yash@turf.com'
const SALT_ROUNDS = 10

/**
 * Validates password strength according to security requirements.
 * Never returns or logs the password value.
 */
function validatePasswordStrength(password) {
  if (!password || typeof password !== 'string') {
    return 'Password is required.'
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.'
  }
  if (password.length > 72) {
    return 'Password must not exceed 72 characters.'
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter (A-Z).'
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter (a-z).'
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number (0-9).'
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return 'Password must include at least one special character (e.g. @, #, $, !).'
  }
  return null
}

/**
 * Securely prompts for sensitive input in the terminal without displaying the password.
 * Masks characters with '*' in TTY mode and mutes echo in non-TTY readline fallback.
 */
function promptSecret(promptText) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      process.stdout.write(promptText)
      let input = ''
      process.stdin.setRawMode(true)
      process.stdin.resume()
      process.stdin.setEncoding('utf8')

      const cleanup = () => {
        process.stdin.setRawMode(false)
        process.stdin.pause()
        process.stdin.removeListener('data', onData)
      }

      const onData = (chunk) => {
        for (const char of chunk) {
          if (char === '\n' || char === '\r' || char === '\u0004') {
            cleanup()
            process.stdout.write('\n')
            resolve(input)
            return
          } else if (char === '\u0003') {
            // Handle Ctrl+C gracefully
            cleanup()
            process.stdout.write('\n')
            process.exit(1)
          } else if (char === '\u0008' || char === '\x7f') {
            // Handle backspace
            if (input.length > 0) {
              input = input.slice(0, -1)
              process.stdout.write('\b \b')
            }
          } else if (char >= ' ') {
            input += char
            process.stdout.write('*')
          }
        }
      }

      process.stdin.on('data', onData)
    } else {
      let muted = false
      const mutableStdout = new Writable({
        write(chunk, encoding, callback) {
          if (!muted) {
            process.stdout.write(chunk, encoding)
          }
          callback()
        },
      })

      const rl = readline.createInterface({
        input: process.stdin,
        output: mutableStdout,
        terminal: true,
      })

      process.stdout.write(promptText)
      muted = true
      rl.question('', (answer) => {
        muted = false
        process.stdout.write('\n')
        rl.close()
        resolve(answer)
      })
    }
  })
}

async function resetOwnerPassword() {
  console.log('\n======================================================')
  console.log('🔑  Book My Slot – Turf Owner Password Reset Utility')
  console.log('======================================================\n')

  try {
    // 1. Find user by exact email and join turf_owners to verify owner profile
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.is_active,
              o.id AS owner_profile_id, o.business_name, o.approval_status
       FROM users u
       LEFT JOIN turf_owners o ON o.user_id = u.id
       WHERE u.email = ?`,
      [TARGET_OWNER_EMAIL]
    )

    if (rows.length === 0) {
      console.error(`❌ Error: No user account found with email: ${TARGET_OWNER_EMAIL}`)
      process.exitCode = 1
      return
    }

    const ownerUser = rows[0]

    // 2. Verify account has the turf owner role ('owner' in users table)
    if (ownerUser.role !== 'owner' || !ownerUser.owner_profile_id) {
      console.error(
        `❌ Error: Account ${TARGET_OWNER_EMAIL} is not a valid Turf Owner account (role: ${ownerUser.role}).`
      )
      process.exitCode = 1
      return
    }

    console.log(`👤 Target Turf Owner Found:`)
    console.log(`   - User ID:         ${ownerUser.id}`)
    console.log(`   - Full Name:       ${ownerUser.full_name}`)
    console.log(`   - Email:           ${ownerUser.email}`)
    console.log(`   - Role:            ${ownerUser.role} (Turf Owner)`)
    console.log(`   - Business Name:   ${ownerUser.business_name}`)
    console.log(`   - Approval Status: ${ownerUser.approval_status}\n`)

    console.log('Password requirements: min 8 chars, uppercase, lowercase, number, and special character.\n')

    // 3. Prompt securely for new password without displaying it
    const newPassword = await promptSecret(`Enter new password for ${TARGET_OWNER_EMAIL}: `)

    // 4. Validate password strength
    const validationError = validatePasswordStrength(newPassword)
    if (validationError) {
      console.error(`\n❌ Error: ${validationError}`)
      process.exitCode = 1
      return
    }

    // 5. Confirm password
    const confirmPassword = await promptSecret('Confirm new password: ')

    if (newPassword !== confirmPassword) {
      console.error('\n❌ Error: Passwords do not match. Password reset aborted.')
      process.exitCode = 1
      return
    }

    // 6. Hash password using bcryptjs (salt rounds 10)
    const salt = await bcrypt.genSalt(SALT_ROUNDS)
    const passwordHash = await bcrypt.hash(newPassword, salt)

    // 7. Update ONLY password_hash for this exact turf owner user
    const [updateResult] = await pool.query(
      `UPDATE users
       SET password_hash = ?
       WHERE id = ? AND email = ? AND role = 'owner'`,
      [passwordHash, ownerUser.id, TARGET_OWNER_EMAIL]
    )

    if (updateResult.affectedRows === 1) {
      console.log(`\n✅ Password successfully updated for turf owner account: ${TARGET_OWNER_EMAIL}`)
      console.log(`🔒 Password hashed with bcryptjs (${SALT_ROUNDS} salt rounds). Only password_hash was updated.`)
      console.log(`🌐 You can now sign in at http://localhost:5173/login\n`)
    } else {
      console.error('\n❌ Error: Could not update the turf owner password.')
      process.exitCode = 1
    }
  } catch (error) {
    console.error('\n❌ Unexpected error during password reset:', error.message)
    process.exitCode = 1
  } finally {
    // 8. Properly close the database connection pool
    await pool.end()
  }
}

resetOwnerPassword()
