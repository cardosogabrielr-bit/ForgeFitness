// Verificação de recompensa no servidor (SSV) do AdMob
// https://developers.google.com/admob/android/ssv
import { verify } from 'node:crypto'

const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json'
let cache = { at: 0, keys: new Map() }

export async function chaves(fetchFn = fetch) {
  if (Date.now() - cache.at < 6 * 3600 * 1000 && cache.keys.size) return cache.keys
  const j = await (await fetchFn(KEYS_URL)).json()
  cache = { at: Date.now(), keys: new Map(j.keys.map((k) => [String(k.keyId), k.pem])) }
  return cache.keys
}

/** Confere a assinatura. `query` = parte da URL após o "?" (sem decodificar). */
export async function verificarSsv(query, keys) {
  const i = query.indexOf('&signature=')
  if (i < 0) return { ok: false, motivo: 'sem assinatura' }
  const conteudo = query.slice(0, i)
  const params = new URLSearchParams(query)
  const pem = keys.get(params.get('key_id') ?? '')
  if (!pem) return { ok: false, motivo: 'key_id desconhecido' }
  const assinatura = Buffer.from(params.get('signature').replace(/-/g, '+').replace(/_/g, '/'), 'base64')
  const ok = verify('sha256', Buffer.from(conteudo), pem, assinatura)
  return ok ? { ok, params } : { ok: false, motivo: 'assinatura inválida' }
}
