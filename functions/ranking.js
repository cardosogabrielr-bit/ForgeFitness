/* Ranking global (opt-in). Fica só no servidor: o app nunca lê ou grava a coleção direto. */

// Curva do RuneScape: XP mínimo de cada nível 1–99 (igual ao app)
export const XP_TABLE = (() => {
  const t = [0, 0]; let pts = 0
  for (let lv = 1; lv < 99; lv++) { pts += Math.floor(lv + 300 * 2 ** (lv / 7)); t.push(Math.floor(pts / 4)) }
  return t
})()
export const nivel = (xp) => { let l = 1; while (l < 99 && xp >= XP_TABLE[l + 1]) l++; return l }

/** Segunda-feira 00:00 de Brasília da semana de `ts`, como 'AAAA-MM-DD' */
export function semanaDe(ts) {
  const d = new Date(ts - 3 * 3600000) // UTC-3
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

const MAX_XP = 200_000_000
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(MAX_XP, Math.floor(v)) : null)

/** Valida o que o app enviou e monta o documento (níveis são recalculados aqui) */
export function montarEntrada(body, agora) {
  const nome = typeof body?.nome === 'string' ? body.nome.replace(/\s+/g, ' ').trim().slice(0, 20) : ''
  if (nome.length < 2) return { erro: 'Escolha um apelido com 2 a 20 letras.' }
  const forXp = num(body.forXp), vigXp = num(body.vigXp), semanaXp = num(body.semanaXp)
  if (forXp === null || vigXp === null || semanaXp === null) return { erro: 'Dados inválidos.' }
  const forLv = nivel(forXp), vigLv = nivel(vigXp)
  const total = forLv + vigLv
  return {
    doc: {
      nome, forXp, vigXp, forLv, vigLv, total, xp: forXp + vigXp,
      // ordena por nível total e desempata pelo XP somado
      totalScore: total * 1e9 + Math.min(999_999_999, forXp + vigXp),
      semana: semanaDe(agora), semanaXp: Math.min(semanaXp, forXp + vigXp),
      atualizado: agora,
    },
  }
}

export const CAMPOS = { total: 'totalScore', for: 'forXp', vig: 'vigXp', semana: 'semanaXp' }
