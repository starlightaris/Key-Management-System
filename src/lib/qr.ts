const PREFIX = 'KEYTRACK:'

export const qrPayload = (code: string) => `${PREFIX}${code}`

/** The key code inside a scanned QR, or null if the QR belongs to something else. */
export function parseScan(data: string) {
  return data.startsWith(PREFIX) ? data.slice(PREFIX.length).trim().toUpperCase() : null
}
