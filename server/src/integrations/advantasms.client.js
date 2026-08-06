// Same phone normalization every SMS client in this codebase uses - AdvantaSMS, like
// Africa's Talking, expects international format even though numbers get entered/stored
// in local Kenyan format (0712345678) everywhere else in the app.
function normalizePhoneNumber(phone) {
  const trimmed = String(phone || '').trim().replace(/[\s-]/g, '')
  if (!trimmed) return trimmed
  if (trimmed.startsWith('+')) return trimmed.slice(1)
  if (trimmed.startsWith('254')) return trimmed
  if (trimmed.startsWith('0')) return `254${trimmed.slice(1)}`
  if (/^[17]\d{8}$/.test(trimmed)) return `254${trimmed}`
  return trimmed
}

// AdvantaSMS only documents a Bulk Send endpoint (up to 1000 messages per request), so a
// single message is just a one-item batch - there is no separate "send one" call to make.
// Callers are expected to check credentials themselves before calling this so a
// not-yet-configured integration never throws - see smsReminder.service.js.
export async function sendSms({ baseUrl, partnerId, apiKey, shortcode }, to, message) {
  if (!baseUrl || !partnerId || !apiKey || !shortcode) {
    return { status: 'Failed', error: 'AdvantaSMS credentials are not configured.' }
  }

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/api/services/sendbulk`
  const payload = {
    count: 1,
    smslist: [
      {
        partnerID: partnerId,
        apikey: apiKey,
        pass_type: 'plain',
        clientsmsid: Date.now(),
        mobile: normalizePhoneNumber(to),
        message,
        shortcode,
      },
    ],
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const rawText = await response.text()
    const data = (() => {
      try {
        return JSON.parse(rawText)
      } catch {
        return null
      }
    })()

    // AdvantaSMS returns a flat error object (e.g. {"response-code":1006,...}) when the
    // whole request is rejected (bad credentials, malformed body), or a {"responses":[...]}
    // array with one entry per message when the request itself was accepted.
    const topLevelCode = data?.['response-code']
    if (!response.ok || !data || (topLevelCode !== undefined && Number(topLevelCode) !== 200)) {
      const detail = data?.['response-description'] || `HTTP ${response.status}`
      console.error('AdvantaSMS send failed (request rejected):', { httpStatus: response.status, detail, rawBody: data ? undefined : rawText })
      return { status: 'Failed', error: detail }
    }

    const result = data.responses?.[0]
    if (!result || Number(result['response-code']) !== 200) {
      console.error('AdvantaSMS send failed (message rejected):', result)
      return { status: 'Failed', error: result?.['response-description'] || 'Message could not be sent.' }
    }
    return { status: 'Sent', providerReference: result.messageid || null }
  } catch (error) {
    return { status: 'Failed', error: error.message }
  }
}
