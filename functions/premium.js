/* FORGE Premium — assinatura via Mercado Pago (Assinaturas sem plano associado). */
import { createHmac, timingSafeEqual } from 'node:crypto'

export const PRECOS = {
  mensal: { valor: Number(process.env.PRECO_MENSAL || 14.9), meses: 1, nome: 'FORGE Premium — mensal' },
  anual: { valor: Number(process.env.PRECO_ANUAL || 119.9), meses: 12, nome: 'FORGE Premium — anual' },
}
export const CARENCIA_MS = 3 * 86400000 // tolerância após a data da próxima cobrança
export const IA_PREMIUM_MES = 10 // fichas com IA por 30 dias no Premium
const MP = 'https://api.mercadopago.com'

/** Validade efetiva: o maior entre a assinatura paga e o Premium dado pelo admin */
export const validade = (d) => Math.max(d?.ate ?? 0, d?.adminAte ?? 0)
export const premiumAtivo = (d, agora = Date.now()) => !!d && validade(d) > agora
export const SEM_PRAZO = Date.UTC(2100, 0, 1)

/** Novo "válido até" a partir da assinatura do Mercado Pago */
export function validadeDe(pre, atual, agora = Date.now()) {
  if (pre.status !== 'authorized') return atual ?? 0 // pausada/cancelada: mantém o período já pago
  const prox = Date.parse(pre.next_payment_date ?? '') || 0
  const meses = pre.auto_recurring?.frequency_type === 'months' ? pre.auto_recurring.frequency : 1
  const base = prox > agora ? prox : agora + meses * 30 * 86400000
  return Math.max(atual ?? 0, base + CARENCIA_MS)
}

/** Confere a assinatura x-signature do webhook (quando o segredo está configurado) */
export function assinaturaOk({ header, requestId, dataId, segredo }) {
  if (!segredo) return true
  const parts = Object.fromEntries(String(header ?? '').split(',').map((p) => p.trim().split('=')))
  if (!parts.ts || !parts.v1) return false
  const id = /^[a-z0-9]+$/i.test(dataId ?? '') ? String(dataId).toLowerCase() : dataId
  let manifest = ''
  if (id) manifest += `id:${id};`
  if (requestId) manifest += `request-id:${requestId};`
  manifest += `ts:${parts.ts};`
  const calc = createHmac('sha256', segredo).update(manifest).digest('hex')
  try { return timingSafeEqual(Buffer.from(calc), Buffer.from(parts.v1)) } catch { return false }
}

export async function mp(path, { method = 'GET', body } = {}) {
  const token = process.env.MP_ACCESS_TOKEN
  if (!token) throw Object.assign(new Error('sem token MP'), { http: 503, publico: 'Pagamentos ainda não estão disponíveis.' })
  const r = await fetch(MP + path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(`MP ${r.status}: ${j.message ?? JSON.stringify(j).slice(0, 200)}`), { http: 502, publico: j.message ? `Mercado Pago: ${j.message}` : 'O Mercado Pago não respondeu. Tente de novo.' })
  return j
}

export function pedidoAssinatura({ plano, email, uid, voltar }) {
  const p = PRECOS[plano]
  return {
    reason: p.nome,
    external_reference: uid,
    payer_email: email,
    back_url: voltar,
    status: 'pending',
    auto_recurring: { frequency: p.meses, frequency_type: 'months', transaction_amount: p.valor, currency_id: 'BRL' },
  }
}
