import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { cicloAtual, custoProxima, resumo, CICLO_MS } from '../regras.js'
import { verificarSsv } from '../ssv.js'

test('ciclo: 5 vídeos para a 1ª ficha, 2 para nova versão, reinicia em 15 dias', () => {
  const t0 = 1_000_000
  let c = cicloAtual(undefined, t0)
  assert.equal(custoProxima(c), 5); assert.equal(resumo(c).faltam, 5); assert.equal(resumo(c).terminaEm, null)
  c = { ...cicloAtual({ inicio: t0, videos: 5, fichas: 0 }, t0 + 1000) }
  assert.equal(resumo(c).podeGerar, true)
  c = cicloAtual({ inicio: t0, videos: 0, fichas: 1 }, t0 + 2000)
  assert.equal(custoProxima(c), 2); assert.equal(resumo(c).terminaEm, t0 + CICLO_MS)
  c = cicloAtual({ inicio: t0, videos: 3, fichas: 1 }, t0 + CICLO_MS)
  assert.deepEqual([c.videos, c.fichas, c.novo], [0, 0, true])
})

test('1ª ficha grátis', () => {
  const c = cicloAtual(undefined, 1)
  const r = resumo(c, false)
  assert.equal(r.podeGerar, true); assert.equal(r.custo, 0); assert.equal(r.gratis, true)
  assert.equal(resumo(c, true).custo, 5)
})

test('SSV: aceita assinatura válida e recusa adulterada', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const pem = publicKey.export({ type: 'spki', format: 'pem' })
  const conteudo = 'ad_network=5450213213286189855&ad_unit=1234&custom_data=&reward_amount=1&reward_item=video&timestamp=1&transaction_id=abc&user_id=UID1'
  const sig = sign('sha256', Buffer.from(conteudo), privateKey).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const keys = new Map([['42', pem]])
  const ok = await verificarSsv(`${conteudo}&signature=${sig}&key_id=42`, keys)
  assert.equal(ok.ok, true); assert.equal(ok.params.get('user_id'), 'UID1')
  const ruim = await verificarSsv(`${conteudo.replace('UID1', 'UID2')}&signature=${sig}&key_id=42`, keys)
  assert.equal(ruim.ok, false)
  assert.equal((await verificarSsv(`${conteudo}&signature=${sig}&key_id=9`, keys)).motivo, 'key_id desconhecido')
})
