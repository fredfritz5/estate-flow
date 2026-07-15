const LIVE_ENDPOINT = 'https://api.africastalking.com/version1/messaging'
const SANDBOX_ENDPOINT = 'https://api.sandbox.africastalking.com/version1/messaging'

// Africa's Talking (like every SMS gateway) requires E.164 international format
// (+254712345678), but phone numbers get entered/stored all over this app in local
// Kenyan format (0712345678) since that's how tenants and staff naturally type them.
// Normalizing here - the one place every SMS send funnels through - means every caller
// (the reminder engine, the test-SMS feature, anything added later) is covered without
// having to remember to do this at each call site.
function normalizePhoneNumber(phone) {
  const trimmed = String(phone || '').trim().replace(/[\s-]/g, '')
  if (!trimmed) return trimmed
  if (trimmed.startsWith('+')) return trimmed
  if (trimmed.startsWith('254')) return `+${trimmed}`
  if (trimmed.startsWith('0')) return `+254${trimmed.slice(1)}`
  if (/^[17]\d{8}$/.test(trimmed)) return `+254${trimmed}`
  return trimmed
}

// Thin fetch-based client (Node's built-in fetch, no extra HTTP dependency needed).
// Callers are expected to check `isEnabled`/credentials themselves before calling this
// so a not-yet-configured integration never throws — see smsReminder.service.js.
export async function sendSms({ username, apiKey, senderId }, to, message) {
  if (!username || !apiKey) {
    return { status: 'Failed', error: "Africa's Talking credentials are not configured." }
  }

  const endpoint = username === 'sandbox' ? SANDBOX_ENDPOINT : LIVE_ENDPOINT
  const body = new URLSearchParams({ username, to: normalizePhoneNumber(to), message, ...(senderId ? { from: senderId } : {}) })

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apiKey,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    })
    const rawText = await response.text()
    const data = (() => {
      try {
        return JSON.parse(rawText)
      } catch {
        return null
      }
    })()
    const recipient = data?.SMSMessageData?.Recipients?.[0]

    if (!response.ok || !recipient || !/^success$/i.test(recipient.status || '')) {
      // The per-recipient status code alone (e.g. "InvalidPhoneNumber", or a bare
      // numeric/legacy code) is often too terse to act on - the top-level Message field
      // and the raw body usually explain *why*, so log everything server-side and surface
      // the clearest piece we have back to the caller.
      console.error("Africa's Talking SMS send failed:", {
        httpStatus: response.status,
        endpoint,
        recipientStatus: recipient?.status,
        message: data?.SMSMessageData?.Message,
        rawBody: data ? undefined : rawText,
      })
      const detail = recipient?.status && data?.SMSMessageData?.Message
        ? `${recipient.status} - ${data.SMSMessageData.Message}`
        : recipient?.status || data?.SMSMessageData?.Message || `HTTP ${response.status}`
      return { status: 'Failed', error: detail }
    }
    return { status: 'Sent', providerReference: recipient.messageId || null }
  } catch (error) {
    return { status: 'Failed', error: error.message }
  }
}
