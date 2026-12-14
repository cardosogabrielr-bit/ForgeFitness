import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarEntrada, nivel, semanaDe, XP_TABLE } from '../ranking.js'

test('curva RuneScape', () => {
  assert.equal(XP_TABLE[2], 83); assert.equal(XP_TABLE[99], 13034431)
  assert.equal(nivel(0), 1); assert.equal(nivel(83), 2); assert.equal(nivel(13034431), 99)
})
test('entrada validada e níveis recalculados no servidor', () => {
  const agora = Date.UTC(2026, 11, 14, 15)
  const { doc } = montarEntrada({ nome: '  Gabriel   C ', forXp: 2100, vigXp: 2900, semanaXp: 99999 }, agora)
  assert.equal(doc.nome, 'Gabriel C'); assert.equal(doc.forLv, nivel(2100)); assert.equal(doc.total, doc.forLv + doc.vigLv)
  assert.equal(doc.semanaXp, 5000); assert.equal(doc.semana, '2026-12-14')
  assert.ok(montarEntrada({ nome: 'x', forXp: 1, vigXp: 1, semanaXp: 0 }, agora).erro)
  assert.ok(montarEntrada({ nome: 'Ana', forXp: -5, vigXp: 1, semanaXp: 0 }, agora).erro)
})
test('semana começa na segunda (Brasília)', () => {
  assert.equal(semanaDe(Date.UTC(2026, 11, 14, 2)), '2026-12-07') // domingo 23h em Brasília
  assert.equal(semanaDe(Date.UTC(2026, 11, 14, 4)), '2026-12-14')
})
