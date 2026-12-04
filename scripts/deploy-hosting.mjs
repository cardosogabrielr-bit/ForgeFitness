// Publica dist/ no Firebase Hosting pela API REST (token de acesso temporário do GitHub Actions).
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const SITE = process.env.HOSTING_SITE || 'forge-fitness-cdd01'
const TOKEN = process.env.ACCESS_TOKEN
const DIR = 'dist'
const API = 'https://firebasehosting.googleapis.com/v1beta1'
if (!TOKEN) throw new Error('ACCESS_TOKEN ausente')

async function call(method, url, body, headers = {}) {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${TOKEN}`, ...(body && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body instanceof Uint8Array ? body : body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status}: ${text.slice(0, 500)}`)
  return text ? JSON.parse(text) : {}
}

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const files = {}, blobs = {}
for (const p of walk(DIR)) {
  const gz = gzipSync(readFileSync(p), { level: 9 })
  const hash = createHash('sha256').update(gz).digest('hex')
  files['/' + relative(DIR, p).split(sep).join('/')] = hash
  blobs[hash] = gz
}

const config = { headers: [
  { glob: '/sw.js', headers: { 'Cache-Control': 'no-cache' } },
  { glob: '/index.html', headers: { 'Cache-Control': 'no-cache' } },
  { glob: '/assets/**', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
] }
const version = await call('POST', `${API}/sites/${SITE}/versions`, { config })
console.log('versão', version.name, '-', Object.keys(files).length, 'arquivos')
const pop = await call('POST', `${API}/${version.name}:populateFiles`, { files })
const need = pop.uploadRequiredHashes || []
console.log('enviando', need.length, 'arquivos novos')
for (const h of need) await call('POST', `${pop.uploadUrl}/${h}`, new Uint8Array(blobs[h]), { 'Content-Type': 'application/octet-stream' })
await call('PATCH', `${API}/${version.name}?update_mask=status`, { status: 'FINALIZED' })
const rel = await call('POST', `${API}/sites/${SITE}/releases?versionName=${encodeURIComponent(version.name)}`, {})
console.log('publicado:', rel.name, `https://${SITE}.web.app/`)
