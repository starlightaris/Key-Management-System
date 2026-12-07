// Writes a PNG QR code for each seeded test key into ./test-qr
import { mkdir, readFile } from 'node:fs/promises'
import QRCode from 'qrcode'

const root = new URL('../', import.meta.url)
const keys = JSON.parse(await readFile(new URL('src/data/seed-keys.json', root), 'utf8'))
const out = new URL('test-qr/', root)
await mkdir(out, { recursive: true })

for (const key of keys) {
  // Same payload as qrPayload() in src/lib/qr.ts
  const file = new URL(`${key.code}.png`, out)
  await QRCode.toFile(decodeURIComponent(file.pathname).replace(/^\/([A-Za-z]:)/, '$1'), `KEYTRACK:${key.code}`, {
    width: 600,
    margin: 2,
  })
  console.log(`test-qr/${key.code}.png  ${key.name}`)
}
