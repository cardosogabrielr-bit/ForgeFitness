import Dexie, { type EntityTable } from 'dexie'
import { SEED_EXERCISES } from './seed'
import catalogo from './data/catalogo.json'

/* Todos os registros têm id (uuid) e updatedAt para permitir sincronização na nuvem no futuro. */

export type Muscle =
  | 'Peito' | 'Costas' | 'Ombros' | 'Bíceps' | 'Tríceps' | 'Antebraço'
  | 'Quadríceps' | 'Posterior' | 'Glúteos' | 'Panturrilha' | 'Abdômen' | 'Cardio'

export const MUSCLES: Muscle[] = [
  'Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Antebraço',
  'Quadríceps', 'Posterior', 'Glúteos', 'Panturrilha', 'Abdômen', 'Cardio',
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

export interface WorkoutItem {
  uid: string
  exerciseId: string
  sets: number
  reps: string // ex.: "10" ou "8-12"
  load?: number // kg sugerida
  rest: number // segundos
  notes?: string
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
  createdAt: number
  updatedAt: number
}

export interface SetLog {
  reps: number | null
  load: number | null
  done: boolean
}

export interface SessionEntry {
  uid: string
  exerciseId: string
  targetReps: string
  rest: number
  sets: SetLog[]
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
  updatedAt: number
}

class ForgeDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  plans!: EntityTable<Plan, 'id'>
  sessions!: EntityTable<Session, 'id'>
  meta!: EntityTable<{ key: string; value: unknown }, 'key'>

  constructor() {
    super('forge')
    this.version(1).stores({
      exercises: 'id, name, muscle, custom',
      plans: 'id, active, updatedAt',
      sessions: 'id, planId, workoutId, startedAt, finishedAt',
    })
    this.version(2).stores({ meta: 'key' })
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
    const toHide = [...existing.values()].filter((e) => !e.custom && !e.catalog && covered.has(e.muscle) && !used.has(e.id))
    await Promise.all(toHide.map((e) => db.exercises.update(e.id, { hidden: true })))
    await db.meta.put({ key: 'catalogVersion', value: catalogo.version })
  })
}

/* ---------- Helpers ---------- */

export function sessionVolume(s: Session) {
  return s.entries.reduce(
    (acc, e) => acc + e.sets.reduce((a, set) => a + (set.done ? (set.reps ?? 0) * (set.load ?? 0) : 0), 0),
    0,
  )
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
  for (const item of workout.items) {
    const last = await lastSetsFor(item.exerciseId)
    const firstRep = parseInt(item.reps, 10)
    entries.push({
      uid: uid(),
      exerciseId: item.exerciseId,
      targetReps: item.reps,
      rest: item.rest,
      sets: Array.from({ length: item.sets }, (_, i) => ({
        reps: last?.[i]?.reps ?? last?.[last.length - 1]?.reps ?? (Number.isNaN(firstRep) ? null : firstRep),
        load: last?.[i]?.load ?? last?.[last.length - 1]?.load ?? item.load ?? null,
        done: false,
      })),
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
  const [exercises, plans, sessions] = await Promise.all([
    db.exercises.toArray(), db.plans.toArray(), db.sessions.toArray(),
  ])
  return { app: 'forge', version: 1, exportedAt: new Date().toISOString(), exercises, plans, sessions }
}

export async function importData(data: { app?: string; exercises?: Exercise[]; plans?: Plan[]; sessions?: Session[] }) {
  if (data.app !== 'forge') throw new Error('Arquivo não é um backup do FORGE.')
  await db.transaction('rw', db.exercises, db.plans, db.sessions, async () => {
    if (data.exercises) await db.exercises.bulkPut(data.exercises)
    if (data.plans) await db.plans.bulkPut(data.plans)
    if (data.sessions) await db.sessions.bulkPut(data.sessions)
  })
}
