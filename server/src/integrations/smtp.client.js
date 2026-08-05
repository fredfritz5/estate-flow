import nodemailer from 'nodemailer'

// Mirrors africastalking.client.js's shape: callers check isEnabled/credentials themselves
// before calling this so a not-yet-configured integration never throws (see
// smsReminder.service.js). A new transporter per send is fine at this volume - no shared
// connection pool to manage or leak.
export async function sendEmail({ smtpHost, smtpPort, smtpUser, smtpPassword, fromAddress }, to, subject, body) {
  if (!smtpHost || !smtpUser || !smtpPassword || !fromAddress) {
    return { status: 'Failed', error: 'SMTP credentials are not configured.' }
  }
  if (!to) {
    return { status: 'Failed', error: 'Recipient has no email on file.' }
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(smtpPort) || 587,
      secure: Number(smtpPort) === 465,
      auth: { user: smtpUser, pass: smtpPassword },
    })
    const info = await transporter.sendMail({ from: fromAddress, to, subject, text: body })
    return { status: 'Sent', providerReference: info.messageId || null }
  } catch (error) {
    console.error('SMTP email send failed:', error.message)
    return { status: 'Failed', error: error.message }
  }
}
