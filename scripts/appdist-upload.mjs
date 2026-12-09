// Envia um APK ao Firebase App Distribution (API REST) e distribui aos testadores.
import { readFileSync } from 'node:fs'

const PROJECT = '397040987125'
const APP_ID = process.env.APPDIST_APP_ID || '1:397040987125:android:5994dbad0d961137024ebc'
const TESTERS = (process.env.APPDIST_TESTERS || 'cardosogabrielr@gmail.com,jonathanjairf@gmail.com').split(',').map((s) => s.trim())
const TOKEN = process.env.ACCESS_TOKEN
const file = process.argv[2]
const H = { Authorization: `Bearer ${TOKEN}`, 'x-goog-user-project': 'forge-fitness-cdd01' }
const api = async (method, url, body, extra = {}) => {
  const r = await fetch(url, { method, headers: { ...H, ...extra }, body })
  const t = await r.text()
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status}: ${t.slice(0, 400)}`)
  return t ? JSON.parse(t) : {}
}

const base = `https://firebaseappdistribution.googleapis.com`
let op = await api('POST', `${base}/upload/v1/projects/${PROJECT}/apps/${APP_ID}/releases:upload`, readFileSync(file),
  { 'X-Goog-Upload-Protocol': 'raw', 'X-Goog-Upload-File-Name': 'forge-teste.apk', 'Content-Type': 'application/octet-stream' })
for (let i = 0; i < 60 && !op.done; i++) { await new Promise((r) => setTimeout(r, 3000)); op = await api('GET', `${base}/v1/${op.name}`) }
if (!op.done || op.error) throw new Error('Falha no processamento: ' + JSON.stringify(op.error ?? op))
const release = op.response.release
console.log('versão:', release.displayVersion, `(${release.buildVersion})`, op.response.result)
const notas = (process.env.NOTAS || '').split('\n')[0].slice(0, 300)
if (notas) await api('PATCH', `${base}/v1/${release.name}?updateMask=release_notes.text`, JSON.stringify({ releaseNotes: { text: notas } }), { 'Content-Type': 'application/json' })
await api('POST', `${base}/v1/${release.name}:distribute`, JSON.stringify({ testerEmails: TESTERS }), { 'Content-Type': 'application/json' })
console.log('distribuída para:', TESTERS.join(', '))
console.log('link do testador:', release.testingUri ?? release.firebaseConsoleUri)
