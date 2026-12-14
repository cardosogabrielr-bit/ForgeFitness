import { FREE_API } from '../ai'
import { startOfWeek } from '../gamification'

export type RankTipo = 'total' | 'for' | 'vig' | 'semana'
export interface RankItem { premium?: boolean; nome: string; forLv: number; vigLv: number; total: number; forXp: number; vigXp: number; xp: number; semanaXp: number; eu: boolean }
export interface RankResp { tipo: RankTipo; lista: RankItem[]; eu: (RankItem & { posicao: number | null }) | null; participantes: number }

async function call(path: string, init: RequestInit = {}) {
  const { idToken } = await import('./sync')
  const token = await idToken()
  if (!token) throw new Error('Entre na sua conta (Perfil) para ver o ranking.')
  let r: Response
  try { r = await fetch(FREE_API + path, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } }) }
  catch { throw new Error('Sem conexão com o servidor do FORGE.') }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erro ?? `Erro ${r.status}`)
  return j
}

export const fetchRanking = (tipo: RankTipo): Promise<RankResp> => call(`/ranking?tipo=${tipo}`)
export const leaveRanking = () => call('/ranking', { method: 'POST', body: JSON.stringify({ sair: true }) })

type Game = { xp: number; vigXp: number; perSession: Map<string, { total: number; cardio: number }>; done: { id: string; finishedAt?: number }[] }

/** XP somado (FOR + VIG) dos treinos terminados desde segunda */
export function weekXp(g: Game) {
  const from = startOfWeek(Date.now())
  return g.done.filter((s) => (s.finishedAt ?? 0) >= from).reduce((a, s) => { const x = g.perSession.get(s.id); return a + (x ? x.total + x.cardio : 0) }, 0)
}

/** Envia o placar do usuário (só quando muda) */
export async function pushRanking(nome: string, g: Game, force = false) {
  const body = { nome, forXp: g.xp, vigXp: g.vigXp, semanaXp: weekXp(g) }
  const key = JSON.stringify({ ...body, w: startOfWeek(Date.now()) })
  if (!force && localStorage.getItem('forge-rank-sent') === key) return
  await call('/ranking', { method: 'POST', body: JSON.stringify(body) })
  try { localStorage.setItem('forge-rank-sent', key) } catch { /* sem storage */ }
}
