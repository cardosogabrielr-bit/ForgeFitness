import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { assinaturaOk, premiumAtivo, validadeDe, CARENCIA_MS, pedidoAssinatura, validade } from '../premium.js'

test('validade a partir da próxima cobrança, com carência', () => {
  const agora = Date.UTC(2026, 11, 14)
  const prox = Date.UTC(2027, 0, 14)
  assert.equal(validadeDe({ status: 'authorized', next_payment_date: new Date(prox).toISOString() }, 0, agora), prox + CARENCIA_MS)
  // cancelada mantém o período pago
  assert.equal(validadeDe({ status: 'cancelled' }, prox, agora), prox)
  assert.ok(premiumAtivo({ ate: agora + 1 }, agora)); assert.ok(!premiumAtivo({ ate: agora - 1 }, agora))
})
test('assinatura do webhook', () => {
  const segredo = 'abc', ts = '1700000000', id = '12345', requestId = 'req-1'
  const v1 = createHmac('sha256', segredo).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex')
  assert.ok(assinaturaOk({ header: `ts=${ts},v1=${v1}`, requestId, dataId: id, segredo }))
  assert.ok(!assinaturaOk({ header: `ts=${ts},v1=00`, requestId, dataId: id, segredo }))
  assert.ok(assinaturaOk({ header: '', segredo: '' })) // sem segredo configurado: não bloqueia (o status é sempre consultado no MP)
})
test('pedido de assinatura', () => {
  const p = pedidoAssinatura({ plano: 'anual', email: 'a@b.com', uid: 'u1', voltar: 'https://x' })
  assert.equal(p.auto_recurring.frequency, 12); assert.equal(p.external_reference, 'u1'); assert.equal(p.status, 'pending')
})

test('Premium de cortesia do admin soma com a assinatura', () => {
  const agora = Date.now()
  assert.ok(premiumAtivo({ ate: 0, adminAte: agora + 1000 }, agora))
  assert.equal(validade({ ate: agora + 5, adminAte: agora + 10 }), agora + 10)
  assert.ok(!premiumAtivo({ ate: 0, adminAte: 0 }, agora))
})
