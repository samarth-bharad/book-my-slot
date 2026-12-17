import { Resend } from 'resend'

let customTransportForTesting = null

/**
 * Allows automated tests to intercept outgoing emails without making external API calls.
 * Pass null to restore normal Resend delivery.
 */
export function setEmailTransportForTesting(handler) {
  customTransportForTesting = handler
}

/**
 * Checks whether Resend email credentials are configured in environment variables.
 */
export function isEmailConfigured() {
  return Boolean(
    process.env.RESEND_API_KEY &&
      process.env.RESEND_API_KEY.trim() !== '' &&
      process.env.EMAIL_FROM &&
      process.env.EMAIL_FROM.trim() !== ''
  )
}

/**
 * Resolves frontend base URL from environment variables.
 */
export function getFrontendBaseUrl() {
  const url = process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173'
  return url.replace(/\/+$/, '')
}

/**
 * Dispatches an email via testing transport (if registered) or Resend SDK.
 * Never logs raw tokens or API secrets.
 */
async function dispatchEmail({ to, subject, html, text, testingMeta = {} }) {
  if (typeof customTransportForTesting === 'function') {
    return customTransportForTesting({ to, subject, html, text, ...testingMeta })
  }

  if (!isEmailConfigured()) {
    return {
      sent: false,
      configured: false,
      reason: 'Email service is not configured. Set RESEND_API_KEY and EMAIL_FROM in server/.env.',
    }
  }

  try {
    const resend = new Resend(process.env.RESEND_API_KEY.trim())
    const { data, error } = await resend.emails.send({
      from: process.env.EMAIL_FROM.trim(),
      to: [to],
      subject,
      html,
      text,
    })

    if (error) {
      console.error('[EmailService] Resend rejected email delivery:', error.name || 'ResendError')
      return {
        sent: false,
        configured: true,
        reason: error.message || 'Resend failed to deliver email.',
      }
    }

    return {
      sent: true,
      configured: true,
      messageId: data?.id || null,
    }
  } catch (err) {
    console.error('[EmailService] Unexpected error sending email:', err.message)
    return {
      sent: false,
      configured: true,
      reason: 'Failed to communicate with email service.',
    }
  }
}

/**
 * Sends a customer verification email using Resend.
 * Never logs the raw verification token or API keys.
 */
export async function sendVerificationEmail({ to, fullName, token }) {
  const frontendUrl = getFrontendBaseUrl()
  const verificationUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`

  const subject = 'Verify your Book My Slot email address'
  const safeName = fullName || 'Player'

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #080c14; color: #f1f5f9; padding: 32px; border-radius: 16px; border: 1px solid #1e293b;">
      <div style="margin-bottom: 24px;">
        <span style="display: inline-block; background-color: #10b981; color: #020617; font-weight: 800; padding: 6px 12px; border-radius: 8px; font-size: 14px;">Book My Slot</span>
      </div>
      <h2 style="margin: 0 0 12px; font-size: 22px; color: #ffffff;">Verify your email address</h2>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">
        Hi ${safeName},<br/><br/>
        Thanks for registering on Book My Slot. Please confirm your email address to unlock turf bookings.
        This verification link expires in <strong>30 minutes</strong>.
      </p>
      <div style="margin: 28px 0;">
        <a href="${verificationUrl}" style="display: inline-block; background-color: #10b981; color: #020617; font-weight: 700; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-size: 14px;">
          Verify Email Address
        </a>
      </div>
      <p style="margin: 0 0 8px; font-size: 12px; color: #94a3b8;">
        If the button does not work, copy and paste this link into your browser:
      </p>
      <p style="margin: 0 0 24px; font-size: 12px; color: #34d399; word-break: break-all;">
        ${verificationUrl}
      </p>
      <hr style="border: none; border-top: 1px solid #1e293b; margin: 20px 0;" />
      <p style="margin: 0; font-size: 11px; color: #64748b;">
        If you did not create an account on Book My Slot, you can safely ignore this email.
      </p>
    </div>
  `

  const text = `Hi ${safeName},\n\nPlease verify your Book My Slot email address by opening the link below (valid for 30 minutes):\n${verificationUrl}\n\nIf you did not create an account, you can ignore this email.`

  return dispatchEmail({
    to,
    subject,
    html,
    text,
    testingMeta: { type: 'email_verification', verificationUrl, token },
  })
}

/**
 * Sends a password reset email using Resend.
 * Never logs the raw reset token or API keys.
 */
export async function sendPasswordResetEmail({ to, fullName, token }) {
  const frontendUrl = getFrontendBaseUrl()
  const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`

  const subject = 'Reset your Book My Slot password'
  const safeName = fullName || 'User'

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #080c14; color: #f1f5f9; padding: 32px; border-radius: 16px; border: 1px solid #1e293b;">
      <div style="margin-bottom: 24px;">
        <span style="display: inline-block; background-color: #10b981; color: #020617; font-weight: 800; padding: 6px 12px; border-radius: 8px; font-size: 14px;">Book My Slot</span>
      </div>
      <h2 style="margin: 0 0 12px; font-size: 22px; color: #ffffff;">Reset your password</h2>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">
        Hi ${safeName},<br/><br/>
        We received a request to reset your Book My Slot password. Click the button below to choose a new password.
        This reset link expires in <strong>30 minutes</strong> and can only be used once.
      </p>
      <div style="margin: 28px 0;">
        <a href="${resetUrl}" style="display: inline-block; background-color: #10b981; color: #020617; font-weight: 700; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-size: 14px;">
          Reset Password
        </a>
      </div>
      <p style="margin: 0 0 8px; font-size: 12px; color: #94a3b8;">
        If the button does not work, copy and paste this link into your browser:
      </p>
      <p style="margin: 0 0 24px; font-size: 12px; color: #34d399; word-break: break-all;">
        ${resetUrl}
      </p>
      <hr style="border: none; border-top: 1px solid #1e293b; margin: 20px 0;" />
      <p style="margin: 0; font-size: 11px; color: #64748b;">
        If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
      </p>
    </div>
  `

  const text = `Hi ${safeName},\n\nReset your Book My Slot password by opening the link below (valid for 30 minutes, single use):\n${resetUrl}\n\nIf you did not request a password reset, you can ignore this email.`

  return dispatchEmail({
    to,
    subject,
    html,
    text,
    testingMeta: { type: 'password_reset', resetUrl, token },
  })
}
