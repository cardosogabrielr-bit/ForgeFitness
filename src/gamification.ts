import { doneSets, sessionVolume, setVolume, type Session } from './db'
import { phases } from './cardio'

/* Tudo aqui é derivado do histórico de treinos: nada é salvo à parte,
   então XP, níveis e conquistas nunca ficam dessincronizados. */

const DAY = 86400000
export const startOfWeek = (ts: number) => {
  const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime()
}
export const dayKey = (ts: number) => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

/* ---------- XP ---------- */

export interface SessionXp {
  total: number; base: number; sets: number; volume: number; prs: number; prNames: string[]
  forgeSets: number // quantas séries valeram em dobro
  forgeBonus: number // bônus de 40% por treino FORGE completo
  forgeExits: number
  /** XP de Fôlego (VIG): só exercícios de cardio */
  cardio: number
  cardioMin: number
}

/* Duas skills, cada uma com a curva 1–99 do RuneScape:
   FOR (Força) — musculação; VIG (Fôlego) — cardio */
export const SKILLS = {
  FOR: { abbr: 'FOR', name: 'Força', icon: '💪' },
  VIG: { abbr: 'VIG', name: 'Fôlego', icon: '🫁' },
} as const

/* Tabela de XP (série normal = 100; no modo FORGE = 200) */
export const XP = {
  completion: 1000, // treino concluído
  set: 100, // por série
  forgeSet: 200, // por série no modo FORGE (dobrado)
  perTon: 200, // a cada 1.000 kg de volume
  pr: 800, // recorde pessoal
  forgeBonusRate: 0.4, // bônus sobre o XP das séries FORGE ao completar o treino
  exitPenalty: 0.1, // cada saída do app corta 10% do bônus
  cardioMin: 50, // Fôlego: por minuto de cardio
  cardioStimMin: 50, // Fôlego: extra por minuto de estímulo (intervalado)
}

/** Fôlego de um treino: minutos de cardio feitos + bônus dos estímulos */
export function cardioXp(s: Session) {
  let min = 0, xp = 0
  for (const e of s.entries) {
    if (!e.cardio) continue
    const m = e.sets.filter((x) => x.done).reduce((a, x) => a + (x.reps ?? 0), 0)
    if (!m) continue
    const ps = phases(e.cardio)
    const tot = ps.reduce((a, p) => a + p.sec, 0) || 1
    const stim = ps.filter((p) => p.kind === 'estimulo').reduce((a, p) => a + p.sec, 0) / tot
    min += m
    xp += Math.round(m * XP.cardioMin + m * stim * XP.cardioStimMin)
  }
  return { min, xp }
}
/** XP de um treino no modo FORGE: séries dobradas + bônus de conclusão */
export function forgeXp(s: Session) {
  const all = s.entries.flatMap((e) => e.sets.filter((x) => x.done))
  const ok = all.filter((x) => x.forge === 'ok').length
  const setXp = ok * XP.forgeSet + (all.length - ok) * XP.set
  const exits = s.forge?.exits ?? 0
  const bonus = s.forge?.completed ? Math.round(ok * XP.forgeSet * XP.forgeBonusRate * Math.max(0, 1 - XP.exitPenalty * exits)) : 0
  return { ok, setXp, bonus, exits }
}

/** Calcula XP de cada treino e os recordes batidos (maior carga por exercício) em ordem cronológica */
export function scoreSessions(sessions: Session[]) {
  const done = sessions.filter((s) => s.finishedAt).sort((a, b) => a.startedAt - b.startedAt)
  const best = new Map<string, number>()
  const perSession = new Map<string, SessionXp>()
  for (const s of done) {
    const prs: string[] = []
    for (const e of s.entries) {
      // unilateral: recorde de cada lado (o lado lesionado tem a própria evolução)
      const sides: [string, (x: Session['entries'][number]['sets'][number]) => { load: number | null; reps: number | null } | undefined][] =
        e.split ? [[':D', (x) => x], [':E', (x) => x.left]] : [['', (x) => x]]
      for (const [k, get] of sides) {
        const loads = e.sets.filter((x) => x.done).map(get).filter((v) => v && v.load && v.reps).map((v) => v!.load!)
        if (!loads.length) continue
        const top = Math.max(...loads)
        const key = e.exerciseId + k
        const prev = best.get(key)
        if (prev !== undefined && top > prev && !prs.includes(e.exerciseId)) prs.push(e.exerciseId)
        if (prev === undefined || top > prev) best.set(key, top)
      }
    }
    // Força considera só o que não é cardio
    const strength = { ...s, entries: s.entries.filter((e) => !e.cardio) }
    const sets = strength.entries.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
    const fx = forgeXp(strength)
    const cx = cardioXp(s)
    const vol = strength.entries.reduce((a, e) => a + e.sets.reduce((b, x) => b + setVolume(x), 0), 0)
    const xp: SessionXp = {
      base: sets > 0 ? XP.completion : 0, // conclusão vai para Força; treino só de cardio leva em Fôlego
      sets: fx.setXp,
      volume: Math.floor(vol / 1000) * XP.perTon,
      prs: prs.length * XP.pr,
      prNames: prs,
      forgeSets: fx.ok,
      forgeBonus: fx.bonus,
      forgeExits: fx.exits,
      cardio: cx.xp + (sets === 0 && cx.min > 0 ? XP.completion : 0),
      cardioMin: cx.min,
      total: 0,
    }
    xp.total = xp.base + xp.sets + xp.volume + xp.prs + xp.forgeBonus
    perSession.set(s.id, xp)
  }
  return { done, perSession }
}

/* ---------- Níveis ---------- */

export const RANKS = [
  { from: 1, name: 'Ferro', color: '#8d95a6' },
  { from: 10, name: 'Bronze', color: '#c98a5a' },
  { from: 25, name: 'Prata', color: '#c7cfdb' },
  { from: 40, name: 'Ouro', color: '#f5c542' },
  { from: 55, name: 'Platina', color: '#5fd3c6' },
  { from: 70, name: 'Diamante', color: '#7cb7ff' },
  { from: 85, name: 'Lenda', color: '#ff6b2c' },
  { from: 99, name: 'Forjado', color: '#ff3d6e' },
]

/* Curva de XP idêntica à do RuneScape (nível 1 a 99):
 * XP(L) = ⌊ ¼ · Σ_{n=1}^{L−1} ⌊ n + 300 · 2^(n/7) ⌋ ⌋  → nível 2 = 83 XP, nível 92 = 6.517.253, nível 99 = 13.034.431 */
export const MAX_LEVEL = 99
export const XP_TABLE: number[] = (() => {
  const t = [0, 0]
  let sum = 0
  for (let n = 1; n < MAX_LEVEL; n++) { sum += Math.floor(n + 300 * 2 ** (n / 7)); t[n + 1] = Math.floor(sum / 4) }
  return t
})()
/** XP total necessário para chegar ao nível L */
export const xpForLevel = (level: number) => XP_TABLE[Math.max(1, Math.min(MAX_LEVEL, level))]
/** XP para sair do nível L para L+1 (0 no nível máximo) */
export const xpToNext = (level: number) => (level >= MAX_LEVEL ? 0 : XP_TABLE[level + 1] - XP_TABLE[level])

export function levelFrom(xp: number) {
  let level = 1
  while (level < MAX_LEVEL && xp >= XP_TABLE[level + 1]) level++
  const rank = [...RANKS].reverse().find((r) => level >= r.from)!
  const max = level >= MAX_LEVEL
  return { level, into: xp - XP_TABLE[level], need: xpToNext(level), max, total: xp, rank }
}

/* ---------- Semanas e sequência ---------- */

export function weeklyStats(done: Session[], goal: number, now = Date.now()) {
  const perWeek = new Map<number, number>()
  const days = new Set<string>()
  for (const s of done) {
    const k = dayKey(s.startedAt)
    if (days.has(k)) continue // vários treinos no mesmo dia contam como uma visita
    days.add(k)
    const w = startOfWeek(s.startedAt)
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1)
  }
  const thisWeek = startOfWeek(now)
  // Sequência: semanas seguidas batendo a meta (a semana atual conta se já bateu)
  let w = (perWeek.get(thisWeek) ?? 0) >= goal ? thisWeek : thisWeek - 7 * DAY
  let streak = 0
  while ((perWeek.get(w) ?? 0) >= goal) { streak++; w -= 7 * DAY }
  // Melhor sequência histórica
  const weeks = [...perWeek.keys()].sort((a, b) => a - b)
  let bestStreak = 0, run = 0, prev = 0
  for (const wk of weeks) {
    if ((perWeek.get(wk) ?? 0) >= goal) { run = prev && wk - prev === 7 * DAY && run ? run + 1 : 1; prev = wk } else { run = 0; prev = 0 }
    bestStreak = Math.max(bestStreak, run)
  }
  const goalWeeks = [...perWeek.values()].filter((n) => n >= goal).length
  return { perWeek, visits: days.size, thisWeekCount: perWeek.get(thisWeek) ?? 0, streak, bestStreak, goalWeeks }
}

/* ---------- Conquistas ---------- */

export interface Achievement { id: string; icon: string; name: string; desc: string; target: number; value: (c: Ctx) => number }
interface Ctx { forge: number; forgeClean: number; forgeSets: number; sessions: number; visits: number; sets: number; volume: number; prs: number; streak: number; goalWeeks: number; early: number; late: number; weekend: number; longest: number }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', icon: '🔥', name: 'Primeira faísca', desc: 'Conclua seu primeiro treino', target: 1, value: (c) => c.sessions },
  { id: 's10', icon: '⚒️', name: 'Pegando o ritmo', desc: '10 treinos concluídos', target: 10, value: (c) => c.sessions },
  { id: 's25', icon: '🏋️', name: 'Frequentador', desc: '25 treinos concluídos', target: 25, value: (c) => c.sessions },
  { id: 's50', icon: '🦾', name: 'Rato de academia', desc: '50 treinos concluídos', target: 50, value: (c) => c.sessions },
  { id: 's100', icon: '🏛️', name: 'Centurião', desc: '100 treinos concluídos', target: 100, value: (c) => c.sessions },
  { id: 'week', icon: '✅', name: 'Semana cumprida', desc: 'Bata sua meta semanal pela primeira vez', target: 1, value: (c) => c.goalWeeks },
  { id: 'streak4', icon: '📅', name: 'Um mês firme', desc: '4 semanas seguidas batendo a meta', target: 4, value: (c) => c.streak },
  { id: 'streak12', icon: '🗓️', name: 'Trimestre de aço', desc: '12 semanas seguidas batendo a meta', target: 12, value: (c) => c.streak },
  { id: 'pr1', icon: '📈', name: 'Novo recorde', desc: 'Supere sua maior carga em um exercício', target: 1, value: (c) => c.prs },
  { id: 'pr10', icon: '🚀', name: 'Máquina de recordes', desc: '10 recordes pessoais', target: 10, value: (c) => c.prs },
  { id: 'sets500', icon: '🔁', name: 'Quinhentas séries', desc: '500 séries concluídas', target: 500, value: (c) => c.sets },
  { id: 'vol10', icon: '🪨', name: '10 toneladas', desc: '10.000 kg de volume total', target: 10000, value: (c) => c.volume },
  { id: 'vol100', icon: '⛰️', name: '100 toneladas', desc: '100.000 kg de volume total', target: 100000, value: (c) => c.volume },
  { id: 'early', icon: '🌅', name: 'Madrugador', desc: '5 treinos começados antes das 7h', target: 5, value: (c) => c.early },
  { id: 'late', icon: '🌙', name: 'Coruja', desc: '5 treinos começados depois das 21h', target: 5, value: (c) => c.late },
  { id: 'weekend', icon: '🎯', name: 'Sem folga', desc: '10 treinos no fim de semana', target: 10, value: (c) => c.weekend },
  { id: 'forge1', icon: '⚔️', name: 'Forjado', desc: 'Complete um treino inteiro no modo FORGE', target: 1, value: (c) => c.forge },
  { id: 'forgeClean', icon: '🧘', name: 'Foco de aço', desc: 'Treino FORGE completo sem sair do app', target: 1, value: (c) => c.forgeClean },
  { id: 'forge10', icon: '🌋', name: 'Mestre da forja', desc: '10 treinos completos no modo FORGE', target: 10, value: (c) => c.forge },
  { id: 'forgeSets', icon: '🔨', name: 'Marreta', desc: '100 séries perfeitas no modo FORGE', target: 100, value: (c) => c.forgeSets },
  { id: 'long', icon: '⏱️', name: 'Maratonista', desc: 'Um treino de 90 minutos ou mais', target: 1, value: (c) => c.longest },
]

export function buildContext(done: Session[], goal: number, prs: number, streakOverride?: number): Ctx {
  const ws = weeklyStats(done, goal)
  const hours = done.map((s) => new Date(s.startedAt).getHours())
  return {
    forge: done.filter((s) => s.forge?.completed).length,
    forgeClean: done.filter((s) => s.forge?.completed && !s.forge.exits).length,
    forgeSets: done.reduce((a, s) => a + s.entries.reduce((b, e) => b + e.sets.filter((x) => x.done && x.forge === 'ok').length, 0), 0),
    sessions: done.length,
    visits: ws.visits,
    sets: done.reduce((a, s) => a + doneSets(s), 0),
    volume: done.reduce((a, s) => a + sessionVolume(s), 0),
    prs,
    streak: streakOverride ?? Math.max(ws.streak, ws.bestStreak),
    goalWeeks: ws.goalWeeks,
    early: hours.filter((h) => h < 7).length,
    late: hours.filter((h) => h >= 21).length,
    weekend: done.filter((s) => [0, 6].includes(new Date(s.startedAt).getDay())).length,
    longest: done.some((s) => s.finishedAt! - s.startedAt >= 90 * 60000) ? 1 : 0,
  }
}

export function evaluate(sessions: Session[], goal: number) {
  const { done, perSession } = scoreSessions(sessions)
  const xp = [...perSession.values()].reduce((a, x) => a + x.total, 0)
  const vigXp = [...perSession.values()].reduce((a, x) => a + x.cardio, 0)
  const prs = [...perSession.values()].reduce((a, x) => a + x.prNames.length, 0)
  const ctx = buildContext(done, goal, prs)
  const achievements = ACHIEVEMENTS.map((a) => {
    const v = a.value(ctx)
    return { ...a, current: Math.min(v, a.target), unlocked: v >= a.target }
  })
  return { done, perSession, xp, level: levelFrom(xp), vigXp, vig: levelFrom(vigXp), totalLevel: levelFrom(xp).level + levelFrom(vigXp).level, week: weeklyStats(done, goal), achievements, ctx }
}

/** O que um treino específico rendeu: XP e conquistas desbloqueadas nele */
export function sessionRewards(sessions: Session[], sessionId: string, goal: number) {
  const target = sessions.find((s) => s.id === sessionId)
  if (!target?.finishedAt) return null
  const upTo = sessions.filter((s) => s.finishedAt && s.startedAt <= target.startedAt)
  const before = evaluate(upTo.filter((s) => s.id !== sessionId), goal)
  const after = evaluate(upTo, goal)
  const unlocked = after.achievements.filter((a) => a.unlocked && !before.achievements.find((b) => b.id === a.id)?.unlocked)
  return { xp: after.perSession.get(sessionId)!, unlocked, levelUp: after.level.level > before.level.level, level: after.level, vigUp: after.vig.level > before.vig.level, vig: after.vig }
}
