import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumir, idade } from '../stats.js'

test('resumo do painel', () => {
  const agora = Date.UTC(2026, 11, 14), D = 86400000
  const users = [
    { uid: 'a', email: 'a@x', provedor: 'google.com', criado: agora - 2 * D, ultimoAcesso: agora - D / 2 },
    { uid: 'b', email: 'b@x', provedor: 'password', criado: agora - 40 * D, ultimoAcesso: agora - 20 * D },
  ]
  const sessoes = [{ uid: 'a', finishedAt: agora - D / 2, forge: true }, { uid: 'b', finishedAt: agora - 20 * D }]
  const perfis = new Map([['a', { goal: 'Hipertrofia', sex: 'Masculino', birthDate: '1995-01-01', level: 'Iniciante' }]])
  const r = resumir({ users, sessoes, perfis, agora })
  assert.equal(r.cadastrados, 2); assert.equal(r.novos.d7, 1); assert.equal(r.treinaram.d7, 1); assert.equal(r.treinaram.d30, 2)
  assert.equal(r.acessaram.d1, 1); assert.equal(r.treinos.forge30, 1)
  assert.deepEqual(r.idade[0], ['25–34', 1]); assert.equal(r.ultimos[0].uid, 'a'); assert.equal(r.ultimos[0].treinos, 1)
  assert.equal(idade('2030-01-01', agora), null)
})
