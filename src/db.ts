import Dexie, { type EntityTable } from 'dexie'
import { SEED_EXERCISES } from './seed'
import catalogo from './data/catalogo.json'

/* Todos os registros têm id (uuid) e updatedAt para permitir sincronização na nuvem no futuro. */

export type Muscle =
  | 'Peito' | 'Costas' | 'Ombros' | 'Bíceps' | 'Tríceps' | 'Antebraço'
  | 'Quadríceps' | 'Posterior' | 'Glúteos' | 'Panturrilha' | 'Abdômen' | 'Cardio' | 'Mobilidade'

export const MUSCLES: Muscle[] = [
  'Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Antebraço',
  'Quadríceps', 'Posterior', 'Glúteos', 'Panturrilha', 'Abdômen', 'Cardio', 'Mobilidade',
]

export const EQUIPMENTS = [
  'Barra', 'Halteres', 'Máquina', 'Polia', 'Peso corporal', 'Smith', 'Kettlebell', 'Elástico', 'Outro',
] as const

export interface Exercise {
  id: string
  name: string
  muscle: Muscle
  equipment: string
  custom: boolean
  notes?: string // anotações pessoais do usuário
  machineId?: string // máquina do catálogo de máquinas (src/data/maquinas.ts)
  brand?: string // marca/modelo da máquina, ex.: "Hammer Strength"
  settings?: Record<string, string> // ajustes pessoais, ex.: { "Altura do banco": "4" }
  /** preferência do usuário: registrar esquerdo/direito separados (padrão: detectado pelo nome) */
  split?: boolean
  updatedAt: number
  /* Campos do catálogo (planilha do banco de exercícios) */
  catalog?: boolean
  hidden?: boolean // exercício básico substituído pelo catálogo
  nameEn?: string
  equipmentDetail?: string
  focus?: string
  tier?: string
  highlight?: string
  pattern?: string
  tips?: string
  source?: string
  videoTitle?: string
  videoUrl?: string
  videoTime?: string
}

export const TIER_ORDER = ['S+', 'S', 'A', 'B', 'C', 'D', 'F']
export const tierRank = (t?: string) => (t ? TIER_ORDER.indexOf(t) : 99)
/** Ordena: exercícios com tier primeiro (S+ → F), depois por nome */
export const byTierThenName = (a: Exercise, b: Exercise) => tierRank(a.tier) - tierRank(b.tier) || a.name.localeCompare(b.name, 'pt-BR')

import type { CardioPlan } from './cardio'

export interface WorkoutItem {
  uid: string
  exerciseId: string
  sets: number
  reps: string // ex.: "10" ou "8-12"
  load?: number // kg sugerida
  rest: number // segundos
  notes?: string
  cardio?: CardioPlan // exercícios de cardio: tempo × intensidade (no lugar de séries/reps)
}

export interface Workout {
  id: string
  name: string // ex.: "Treino A — Peito e Tríceps"
  items: WorkoutItem[]
}

export interface Plan {
  id: string
  name: string
  notes?: string
  active: boolean
  workouts: Workout[]
  /** Treino pulado: conta como "feito" para a rotação, sem registrar sessão */
  skip?: { workoutId: string; at: number }
  createdAt: number
  updatedAt: number
}

export interface SetLog {
  reps: number | null
  load: number | null
  done: boolean
  /** Modo FORGE: 'ok' = registrada dentro do grace e sem sair do app (XP dobrado) */
  forge?: 'ok' | 'fail'
  /** Exercício unilateral registrado por lado: reps/load acima = lado DIREITO; aqui o ESQUERDO */
  left?: { reps: number | null; load: number | null }
}

export interface SessionEntry {
  uid: string
  exerciseId: string
  targetReps: string
  rest: number
  notes?: string // observação da ficha (personal / IA)
  cardio?: CardioPlan
  /** registra esquerdo e direito separados (unilateral) */
  split?: boolean
  sets: SetLog[] // no cardio: 1 registro (reps = minutos)
}

export interface Session {
  id: string
  planId: string
  workoutId: string
  workoutName: string
  startedAt: number
  finishedAt?: number
  entries: SessionEntry[]
  notes?: string
  forge?: ForgeData
  updatedAt: number
}

/* ---------- Modo FORGE ---------- */

export interface ForgeConfig {
  work: number // segundos de execução por série
  rest: number | 'plan' // descanso fixo ou o da ficha
  grace: number // segundos para registrar peso × repetições
  countdown: boolean // contagem 3-2-1 antes de cada série
  sound: boolean
  voice: boolean
  /** o usuário escolheu a voz por conta própria (antes era ligada por padrão) */
  voiceSet?: boolean
}
export type ForgePhase = 'ready' | 'countdown' | 'work' | 'grace' | 'rest' | 'done'
export interface ForgeData {
  config: ForgeConfig
  exits: number // saídas do app (cada uma corta 10% do bônus)
  completed: boolean // terminou todas as séries no modo FORGE
  aborted?: boolean
  runtime?: { phase: ForgePhase; entry: number; set: number; phaseEnd: number; pausedLeft?: number }
}
export const DEFAULT_FORGE: ForgeConfig = { work: 45, rest: 'plan', grace: 20, countdown: true, sound: true, voice: false }

/* ---------- Perfil e medidas ---------- */

/** Lesão, dor ou limitação informada pelo usuário (onboarding completo / Perfil) */
export interface Injury {
  region: string
  kind: string // Lesão, Dor, Cirurgia, Limitação
  status: 'atual' | 'recuperado'
  pain?: number // 0 a 10
  triggers?: string[] // movimentos que pioram
  note?: string
}
export interface Health {
  injuries: Injury[]
  parq: string[] // perguntas de prontidão respondidas com "sim"
  secondaryGoals?: string[]
  targetDate?: string // AAAA-MM-DD
  motivation?: string
  sports?: string
  avoid?: string // exercícios que não quer fazer
  likes?: string // exercícios que gosta
  completedAt?: number
}

export interface Profile {
  name: string
  sex: '' | 'Masculino' | 'Feminino' | 'Prefiro não informar'
  birthDate?: string // AAAA-MM-DD
  heightCm?: number
  weightGoal?: number
  goal: string
  level: string
  experience?: string // há quanto tempo treina
  daysPerWeek: number
  minutes: number
  location: string
  equipment: string[]
  focus: string
  restrictions: string
  notes: string
  gymMachines?: string[] // máquinas disponíveis na academia do usuário
  gymFree?: string[] // pesos livres e acessórios (passeio pela academia)
  dumbbellMax?: number // halter mais pesado disponível (kg)
  gymName?: string
  gymTourAt?: number
  onboardedAt?: number
  rankingOn?: boolean // participa do ranking global (opt-in)
  rankingName?: string // apelido público no ranking
  health?: Health
  updatedAt: number
}

export const DEFAULT_PROFILE: Profile = {
  name: '', sex: '', goal: 'Hipertrofia', level: 'Iniciante', daysPerWeek: 3, minutes: 60,
  location: 'Academia', equipment: ['Barra', 'Halteres', 'Máquina', 'Polia', 'Smith', 'Peso corporal'],
  focus: '', restrictions: '', notes: '', updatedAt: 0,
}

export interface BodyLog {
  id: string
  date: number
  weight?: number
  bodyFat?: number
  waist?: number
  hip?: number
  chest?: number
  arm?: number
  thigh?: number
  updatedAt: number
}

export const MEASURES: { key: keyof BodyLog; label: string; unit: string }[] = [
  { key: 'weight', label: 'Peso', unit: 'kg' },
  { key: 'bodyFat', label: 'Gordura', unit: '%' },
  { key: 'waist', label: 'Cintura', unit: 'cm' },
  { key: 'hip', label: 'Quadril', unit: 'cm' },
  { key: 'chest', label: 'Peito', unit: 'cm' },
  { key: 'arm', label: 'Braço', unit: 'cm' },
  { key: 'thigh', label: 'Coxa', unit: 'cm' },
]

export async function getProfile(): Promise<Profile | null> {
  const p = (await db.meta.get('profile'))?.value as Profile | undefined
  return p ? { ...DEFAULT_PROFILE, ...p } : null
}
export async function saveProfile(patch: Partial<Profile>) {
  const cur = (await getProfile()) ?? DEFAULT_PROFILE
  await db.meta.put({ key: 'profile', value: { ...cur, ...patch, updatedAt: Date.now() } })
}
export const ageFrom = (birth?: string) => {
  if (!birth) return undefined
  const b = new Date(birth + 'T12:00:00'); const n = new Date()
  let a = n.getFullYear() - b.getFullYear()
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--
  return a > 0 && a < 120 ? a : undefined
}
export const bmi = (weight?: number, heightCm?: number) =>
  weight && heightCm ? weight / (heightCm / 100) ** 2 : undefined

class ForgeDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  plans!: EntityTable<Plan, 'id'>
  sessions!: EntityTable<Session, 'id'>
  meta!: EntityTable<{ key: string; value: unknown }, 'key'>
  bodyLogs!: EntityTable<BodyLog, 'id'>

  constructor() {
    super('forge')
    this.version(1).stores({
      exercises: 'id, name, muscle, custom',
      plans: 'id, active, updatedAt',
      sessions: 'id, planId, workoutId, startedAt, finishedAt',
    })
    this.version(2).stores({ meta: 'key' })
    this.version(3).stores({ bodyLogs: 'id, date' })
    this.on('populate', (tx) => {
      const now = Date.now()
      tx.table('exercises').bulkAdd(
        SEED_EXERCISES.map(([id, name, muscle, equipment]) => ({ id, name, muscle, equipment, custom: false, updatedAt: now })),
      )
    })
  }
}

export const db = new ForgeDB()

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)

/* ---------- Catálogo (planilha) ---------- */

/**
 * Aplica o catálogo gerado por `npm run importar`:
 * - insere/atualiza os exercícios da planilha, preservando as anotações pessoais;
 * - esconde exercícios básicos dos grupos que a planilha já cobre (se não estiverem em nenhuma ficha).
 */
export async function syncCatalog() {
  const current = await db.meta.get('catalogVersion')
  if (current?.value === catalogo.version) return
  const covered = new Set<string>(catalogo.covered)
  await db.transaction('rw', db.exercises, db.plans, db.meta, async () => {
    const existing = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    const now = Date.now()
    await db.exercises.bulkPut(
      catalogo.exercises.map((c) => ({
        ...(c as Partial<Exercise>), id: c.id, name: c.name, muscle: c.muscle as Muscle, equipment: c.equipment,
        custom: false, catalog: true, notes: existing.get(c.id)?.notes, updatedAt: now,
      })),
    )
    const used = new Set((await db.plans.toArray()).flatMap((p) => p.workouts.flatMap((w) => w.items.map((i) => i.exerciseId))))
    const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    const catalogNames = new Set(catalogo.exercises.map((c) => norm(c.name)))
    // Esconde os básicos de grupos bem cobertos pela planilha, e os de nome igual a um da planilha
    const toHide = [...existing.values()].filter((e) => !e.custom && !e.catalog && !used.has(e.id) && (covered.has(e.muscle) || catalogNames.has(norm(e.name))))
    await Promise.all(toHide.map((e) => db.exercises.update(e.id, { hidden: true })))
    await db.meta.put({ key: 'catalogVersion', value: catalogo.version })
  })
}

/* ---------- Helpers ---------- */

/** Volume de uma série (soma os dois lados quando é unilateral) */
export const setVolume = (x: SetLog) =>
  x.done ? (x.reps ?? 0) * (x.load ?? 0) + (x.left ? (x.left.reps ?? 0) * (x.left.load ?? 0) : 0) : 0

export function sessionVolume(s: Session) {
  return s.entries.reduce((acc, e) => acc + e.sets.reduce((a, set) => a + setVolume(set), 0), 0)
}

export type Side = 'D' | 'E'
/** Valor de um lado da série (D = reps/load da série; E = left) */
export const sideVal = (set: SetLog, side: Side, k: 'reps' | 'load') => (side === 'E' ? set.left?.[k] ?? null : set[k])
export function writeSide(set: SetLog, side: Side, k: 'reps' | 'load', v: number | null) {
  if (side === 'E') set.left = { reps: set.left?.reps ?? null, load: set.left?.load ?? null, [k]: v }
  else set[k] = v
}
/** Liga/desliga o registro por lado num exercício do treino */
export function setSplit(e: SessionEntry, on: boolean) {
  e.split = on || undefined
  for (const x of e.sets) {
    if (on) x.left ??= { reps: x.reps, load: x.load }
    else delete x.left
  }
}

const UNI = /unilateral|bulgaro|afundo|passada|avanco|serrote|kroc|meadows|pistol|caixote|step.?up|concentrad|um bra[cç]o|uma perna|split squat|renegada|lunge/i
/** Exercício feito um lado de cada vez (entra com esquerdo e direito separados por padrão) */
export function isUnilateral(ex?: Pick<Exercise, 'name' | 'pattern' | 'split'> | null) {
  if (!ex) return false
  if (ex.split !== undefined) return ex.split
  return UNI.test((ex.name + ' ' + (ex.pattern ?? '')).normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
}

export function doneSets(s: Session) {
  return s.entries.reduce((acc, e) => acc + e.sets.filter((x) => x.done).length, 0)
}

/** 1RM estimado (Epley) */
export const epley = (load: number, reps: number) => (reps <= 1 ? load : load * (1 + reps / 30))

/** Últimas séries feitas de um exercício (para pré-preencher a execução) */
export async function lastSetsFor(exerciseId: string): Promise<SetLog[] | null> {
  const sessions = await db.sessions.orderBy('startedAt').reverse().filter((s) => !!s.finishedAt).limit(30).toArray()
  for (const s of sessions) {
    const e = s.entries.find((x) => x.exerciseId === exerciseId && x.sets.some((y) => y.done))
    if (e) return e.sets.filter((y) => y.done)
  }
  return null
}

export async function startSession(plan: Plan, workout: Workout): Promise<string> {
  const entries: SessionEntry[] = []
  const exs = new Map((await db.exercises.bulkGet(workout.items.map((i) => i.exerciseId))).filter(Boolean).map((e) => [e!.id, e!]))
  for (const item of workout.items) {
    const last = await lastSetsFor(item.exerciseId)
    const firstRep = parseInt(item.reps, 10)
    const split = !item.cardio && isUnilateral(exs.get(item.exerciseId))
    entries.push({
      uid: uid(),
      exerciseId: item.exerciseId,
      targetReps: item.reps,
      rest: item.rest,
      notes: item.notes,
      cardio: item.cardio,
      split: split || undefined,
      sets: item.cardio ? [{ reps: item.cardio.totalMin, load: null, done: false }] : Array.from({ length: item.sets }, (_, i) => {
        const ref = last?.[i] ?? last?.[last.length - 1]
        const reps = ref?.reps ?? (Number.isNaN(firstRep) ? null : firstRep)
        const load = ref?.load ?? item.load ?? null
        // unilateral: repete a última carga de cada lado (o lesionado costuma ser diferente)
        return { reps, load, done: false, ...(split ? { left: { reps: ref?.left?.reps ?? reps, load: ref?.left?.load ?? load } } : {}) }
      }),
    })
  }
  const id = uid()
  await db.sessions.add({
    id,
    planId: plan.id,
    workoutId: workout.id,
    workoutName: workout.name,
    startedAt: Date.now(),
    entries,
    updatedAt: Date.now(),
  })
  return id
}

/* ---------- Backup ---------- */

export async function exportData() {
  const [exercises, plans, sessions, bodyLogs, profile] = await Promise.all([
    db.exercises.toArray(), db.plans.toArray(), db.sessions.toArray(), db.bodyLogs.toArray(), getProfile(),
  ])
  // A chave de IA nunca vai para o backup
  return { app: 'forge', version: 2, exportedAt: new Date().toISOString(), profile, exercises, plans, sessions, bodyLogs }
}

export async function importData(data: {
  app?: string; exercises?: Exercise[]; plans?: Plan[]; sessions?: Session[]; bodyLogs?: BodyLog[]; profile?: Profile | null
}) {
  if (data.app !== 'forge') throw new Error('Arquivo não é um backup do FORGE.')
  await db.transaction('rw', [db.exercises, db.plans, db.sessions, db.bodyLogs, db.meta], async () => {
    if (data.exercises) await db.exercises.bulkPut(data.exercises)
    if (data.plans) await db.plans.bulkPut(data.plans)
    if (data.sessions) await db.sessions.bulkPut(data.sessions)
    if (data.bodyLogs) await db.bodyLogs.bulkPut(data.bodyLogs)
    if (data.profile) await db.meta.put({ key: 'profile', value: data.profile })
  })
}

/* ---------- Sugestão de carga (dupla progressão) ---------- */

/** Faixa de repetições da meta: "8-12" → [8, 12]; "10" → [10, 10] */
export function repRange(target: string): [number, number] | null {
  const n = target.match(/\d+/g)?.map(Number)
  if (!n?.length) return null
  return [n[0], n[n.length - 1]]
}

/**
 * Se na última vez TODAS as séries chegaram ao topo da faixa, sugere subir a carga.
 * Incremento: 2,5 kg (barra/máquina/polia) ou 2 kg (halteres/kettlebell).
 */
export function loadSuggestion(last: SetLog[] | null, target: string, equipment?: string) {
  const range = repRange(target)
  const sets = last?.filter((s) => s.done && s.load != null && s.reps != null) ?? []
  if (!range || !sets.length) return null
  const top = Math.max(...sets.map((s) => s.load!))
  const atTop = sets.filter((s) => s.load === top)
  if (atTop.every((s) => s.reps! >= range[1])) {
    const step = equipment === 'Halteres' || equipment === 'Kettlebell' ? 2 : 2.5
    return { kind: 'up' as const, load: Math.round((top + step) * 10) / 10, from: top, reps: range[1] }
  }
  if (atTop.some((s) => s.reps! < range[0])) return { kind: 'hold' as const, load: top, from: top, reps: range[0] }
  return null
}
