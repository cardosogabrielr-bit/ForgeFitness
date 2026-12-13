import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { db, DEFAULT_FORGE, startSession, type ForgeConfig } from '../db'
import { Choice } from '../components/fields'
import { XP } from '../gamification'
import { Icon, useExerciseMap } from '../ui'
import { keepAwake, say, unlockAudio } from './sound'
import { track } from '../cloud/analytics'

const fmtSec = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}min${s % 60 ? ` ${s % 60}s` : ''}` : `${s}s`)

export default function ForgeSetup() {
  const { planId, workoutId } = useParams()
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const plan = useLiveQuery(() => db.plans.get(planId!), [planId])
  const saved = useLiveQuery(async () => (await db.meta.get('forgeConfig'))?.value as ForgeConfig | undefined, [])
  const [cfg, setCfg] = useState<ForgeConfig | null>(null)
  const merged = { ...DEFAULT_FORGE, ...(saved ?? {}) }
  if (!merged.voiceSet) merged.voice = false // voz pausa a música no iPhone: só liga se a pessoa escolher
  const c = cfg ?? merged
  const set = <K extends keyof ForgeConfig>(k: K, v: ForgeConfig[K]) => setCfg({ ...c, [k]: v })

  const workout = plan?.workouts.find((w) => w.id === workoutId)
  if (plan === undefined) return null
  if (!plan || !workout) return <div className="empty"><h3>Treino não encontrado</h3></div>

  const totalSets = workout.items.reduce((a, it) => a + it.sets, 0)
  const restOf = (r: number) => (c.rest === 'plan' ? r : c.rest)
  const estSec = workout.items.reduce((a, it) => a + it.sets * ((c.countdown ? 3 : 0) + c.work + c.grace + restOf(it.rest)), 0)
  const maxXp = totalSets * XP.forgeSet
  const bonus = Math.round(maxXp * XP.forgeBonusRate)

  const ignite = async () => {
    unlockAudio({ sound: c.sound, voice: c.voice }) // precisa acontecer neste toque
    say('A forja está acesa.')
    void keepAwake(true) // não espera: em alguns iPhones o pedido nunca responde
    await db.meta.put({ key: 'forgeConfig', value: c })
    const id = await startSession(plan, workout)
    await db.sessions.update(id, {
      forge: { config: c, exits: 0, completed: false, runtime: { phase: 'ready', entry: 0, set: 0, phaseEnd: 0 } },
    })
    track('workout_start', { mode: 'forge' })
    nav(`/forge/sessao/${id}`, { replace: true })
  }

  return (
    <div className="forge-setup">
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn ghost sm" onClick={() => nav(-1)}><Icon.back /> Voltar</button>
      </div>
      <div className="forge-hero">
        <div className="forge-flame">🔥</div>
        <div>
          <div className="small" style={{ color: 'var(--accent)', fontWeight: 800, letterSpacing: '.12em' }}>MODO FORGE</div>
          <h1>{workout.name}</h1>
          <div className="sub muted">{workout.items.length} exercícios · {totalSets} séries · ~{Math.round(estSec / 60)} min</div>
        </div>
      </div>

      <div className="forge-stakes">
        <div><strong>{XP.forgeSet} XP</strong><span>por série (2×)</span></div>
        <div><strong>+{bonus.toLocaleString('pt-BR')}</strong><span>bônus de 40% se completar</span></div>
        <div><strong>{(maxXp + bonus).toLocaleString('pt-BR')}</strong><span>XP máximo</span></div>
      </div>

      <div className="card stack">
        <h3>Tempos</h3>
        <div className="field">Execução de cada série
          <Choice options={[30, 40, 45, 60, 90]} value={c.work} fmt={fmtSec} onChange={(v) => set('work', v)} />
        </div>
        <div className="field">Grace (para registrar peso × repetições)
          <Choice options={[10, 15, 20, 30, 45]} value={c.grace} fmt={fmtSec} onChange={(v) => set('grace', v)} />
        </div>
        <div className="field">Descanso entre séries
          <Choice<number | 'plan'> options={['plan', 45, 60, 90, 120, 180]} value={c.rest}
            fmt={(v) => (v === 'plan' ? 'Da ficha' : fmtSec(v as number))} onChange={(v) => set('rest', v)} />
        </div>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={c.countdown} onChange={(e) => set('countdown', e.target.checked)} /> Contagem 3-2-1 antes de cada série
        </label>
      </div>

      <div className="card stack" style={{ marginTop: 12 }}>
        <h3>Som</h3>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={c.sound} onChange={(e) => set('sound', e.target.checked)} /> Beeps de início, fim e contagem
        </label>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={c.voice} onChange={(e) => setCfg({ ...c, voice: e.target.checked, voiceSet: true })} /> Narração por voz <span className="small muted">(pausa a sua música)</span>
        </label>
        <p className="small muted" style={{ margin: 0 }}>Os beeps tocam junto com a sua música; a narração por voz pausa a música e o iPhone não retoma sozinho. No iPhone, a chave de silencioso precisa estar desligada.</p>
      </div>

      <div className="card stack" style={{ marginTop: 12 }}>
        <h3>Regras da forja</h3>
        <ul className="rules">
          <li>Cada série tem <strong>{fmtSec(c.work)}</strong> de execução. Depois você tem <strong>{fmtSec(c.grace)}</strong> de grace para registrar o peso e as repetições.</li>
          <li>Série registrada dentro do grace vale <strong>{XP.forgeSet} XP</strong>. Se o grace acabar, ela vale só {XP.set} XP.</li>
          <li>A tela fica ligada. <strong>Sair do app</strong> faz a série atual perder o dobro e corta <strong>10% do bônus</strong> a cada saída.</li>
          <li>Termine todas as séries para ganhar o <strong>bônus de 40%</strong> sobre o XP das séries perfeitas.</li>
        </ul>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3 style={{ marginBottom: 8 }}>Sequência</h3>
        {workout.items.map((it, i) => (
          <div key={it.uid} className="row small" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
            <span className="tag">{i + 1}</span>
            <span className="spacer">{exMap.get(it.exerciseId)?.name ?? 'Exercício'}</span>
            <span className="muted">{it.sets}× {it.reps} · {fmtSec(restOf(it.rest))}</span>
          </div>
        ))}
      </div>

      <button className="btn primary block forge-ignite" disabled={!workout.items.length} onClick={ignite}>
        🔥 Acender a forja
      </button>
    </div>
  )
}
