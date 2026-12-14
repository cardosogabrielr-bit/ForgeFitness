import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db, startSession, type Plan, type Workout } from '../db'
import { Ico, Icon, Modal, useExerciseMap } from '../ui'
import { createPlan } from './Plans'
import { useGame, useProfile } from '../hooks'
import { track } from '../cloud/analytics'
import { SkillRow } from '../components/skills'
import { FreeAiInvite } from '../components/FreeAi'

export default function Home() {
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const profile = useProfile()
  const game = useGame()
  const plan = useLiveQuery(() => db.plans.filter((p) => p.active).first().then((p) => p ?? null), [])
  const sessions = useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().limit(30).toArray(), []) ?? []
  const open = sessions.find((s) => !s.finishedAt)
  const finished = sessions.filter((s) => s.finishedAt)

  // Próximo treino sugerido: o seguinte ao último feito desta ficha
  let nextIdx = 0
  if (plan) {
    const last = finished.find((s) => s.planId === plan.id)
    // o mais recente entre o último treino feito e o último pulado define a rotação
    const ref = plan.skip && (!last || plan.skip.at > (last.finishedAt ?? 0)) ? plan.skip.workoutId : last?.workoutId
    const i = ref ? plan.workouts.findIndex((w) => w.id === ref) : -1
    const n = plan.workouts.length
    nextIdx = -1
    for (let k = 1; k <= n; k++) {
      const j = ((i >= 0 ? i : -1) + k) % n
      if (plan.workouts[j].items.length) { nextIdx = j; break }
    }
  }

  const start = async (p: Plan, w: Workout) => {
    if (open && !confirm('Há um treino em andamento. Começar outro mesmo assim?')) return
    track('workout_start', { mode: 'guiado' })
    nav(`/treino/${await startSession(p, w)}`)
  }

  const [ordering, setOrdering] = useState(false)
  const [pick, setPick] = useState<number | null>(null)
  const reorder = async (i: number, d: number) => {
    if (!plan) return
    const ws = [...plan.workouts]; const j = i + d
    ;[ws[i], ws[j]] = [ws[j], ws[i]]
    setPick(null)
    await db.plans.update(plan.id, { workouts: ws, updatedAt: Date.now() })
  }
  const skip = async (w: Workout) => {
    if (!plan || !confirm(`Pular "${w.name}"? Ele não conta como treino feito e a ficha segue para o próximo.`)) return
    track('workout_skip')
    setPick(null)
    await db.plans.update(plan.id, { skip: { workoutId: w.id, at: Date.now() }, updatedAt: Date.now() })
  }
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="tab-title">{greet}{profile?.name ? `, ${profile.name.split(' ')[0]}` : ''} <Ico n="strength" /></h1>
          <div className="sub">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
      </div>

      {/* Resumo: ofensiva + skills FOR / VIG */}
      {game && (
        <div className="card click home-summary" onClick={() => nav('/evolucao')}>
          <div className="row">
            <div className="spacer">
              <div className="small muted" style={{ fontWeight: 700 }}>OFENSIVA</div>
              <div style={{ fontWeight: 900, fontSize: '1.35rem' }}>{game.week.streak > 0 ? `${game.week.streak} semana${game.week.streak > 1 ? 's' : ''}` : '0 semanas'}</div>
              <div className="small muted">{game.week.thisWeekCount}/{game.goal} treinos nesta semana{game.week.thisWeekCount >= game.goal ? ' · meta batida' : ''}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="small muted" style={{ fontWeight: 700 }}>NÍVEL TOTAL</div>
              <div style={{ fontWeight: 900, fontSize: '1.35rem' }}>{game.totalLevel}</div>
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <SkillRow skill="FOR" lv={game.level} />
            <SkillRow skill="VIG" lv={game.vig} />
          </div>
        </div>
      )}

      <FreeAiInvite />

      {open && (
        <div className="card click" style={{ borderColor: 'var(--accent)', marginBottom: 16 }} onClick={() => nav(open.forge ? `/forge/sessao/${open.id}` : `/treino/${open.id}`)}>
          <div className="row">
            <div className="spacer">
              <div className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>{open.forge ? 'MODO FORGE EM ANDAMENTO' : 'EM ANDAMENTO'}</div>
              <h2>{open.workoutName}</h2>
              <div className="small muted">Começou às {new Date(open.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            <button className="btn primary">Continuar</button>
          </div>
        </div>
      )}

      {plan === undefined ? null : !plan ? (
        <div className="empty">
          <h3>Nenhuma ficha ativa</h3>
          <p>Monte sua ficha para começar a treinar.</p>
          <button className="btn primary" style={{ marginTop: 10 }} onClick={async () => nav(`/fichas/${await createPlan()}`)}>
            <Icon.plus /> Criar ficha
          </button>
          <button className="btn" style={{ marginTop: 10, marginLeft: 8 }} onClick={() => nav('/fichas/ia')}><Ico n="ai" />Montar com IA</button>
        </div>
      ) : nextIdx >= 0 && !open && (() => {
        const w = plan.workouts[pick ?? nextIdx] ?? plan.workouts[nextIdx]
        const muscles = [...new Set(w.items.map((it) => exMap.get(it.exerciseId)?.muscle).filter(Boolean))]
        return (
          <div className="card next-hero">
            <div className="row">
              <div className="small spacer" style={{ fontWeight: 800, letterSpacing: '.1em', color: 'var(--accent)' }}>{pick != null && pick !== nextIdx ? 'TREINO DE HOJE' : 'PRÓXIMO TREINO'}</div>
              <button className="btn ghost sm" onClick={() => setOrdering(true)}>⇅ Ordem</button>
            </div>
            <h2 style={{ fontSize: '1.45rem', margin: '4px 0' }}>{w.name}</h2>
            <div className="small muted">{w.items.length} exercícios · {w.items.reduce((a, it) => a + it.sets, 0)} séries{muscles.length ? ` · ${muscles.join(', ')}` : ''}</div>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn primary spacer" style={{ minHeight: 52, fontSize: '1.05rem' }} onClick={() => start(plan, w)}>
                <Icon.play /> Executar
              </button>
              <button className="btn forge-btn" style={{ minHeight: 52 }} onClick={() => nav(`/forge/${plan.id}/${w.id}`)}><Ico n="fire" />FORGE</button>
            </div>
            <button className="btn ghost sm" style={{ marginTop: 8, width: '100%' }} onClick={() => skip(w)}>⏭ Pular este treino</button>
            <div className="small muted" style={{ marginTop: 8 }}>Ficha: {plan.name} · sequência {plan.workouts.map((x) => x.name.split(/[—-]/)[0].trim()).join(' → ')}</div>
          </div>
        )
      })()}

      <div className="card click row" style={{ marginTop: 4 }} onClick={() => nav('/recomendados')}>
        <Ico n="cart" />
        <div className="spacer"><strong>Recomendados para o seu treino</strong><div className="small muted">Acessórios, suplementos e cardio</div></div>
        <span className="muted">›</span>
      </div>

      {ordering && plan && (
        <Modal title="Ordem dos treinos" onClose={() => setOrdering(false)}>
          <p className="small muted" style={{ marginTop: 0 }}>Use as setas para mudar a sequência da ficha. Toque em um treino para fazê-lo hoje (a ordem não muda).</p>
          <div className="list">
            {plan.workouts.map((w, i) => (
              <div key={w.id} className="list-item click" style={i === (pick ?? nextIdx) ? { borderColor: 'var(--accent)' } : undefined}
                onClick={() => { if (w.items.length) { setPick(i === nextIdx ? null : i); setOrdering(false) } }}>
                <span className="tag accent">{i + 1}</span>
                <div className="spacer" style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{w.name}</div>
                  <div className="small muted">{w.items.length} exercícios</div>
                </div>
                {i === (pick ?? nextIdx) && <span className="tag accent">{pick != null && pick !== nextIdx ? 'Hoje' : 'Próximo'}</span>}
                <button className="btn icon sm ghost" disabled={i === 0} onClick={(e) => { e.stopPropagation(); reorder(i, -1) }} aria-label="Subir"><Icon.up /></button>
                <button className="btn icon sm ghost" disabled={i === plan.workouts.length - 1} onClick={(e) => { e.stopPropagation(); reorder(i, 1) }} aria-label="Descer"><Icon.down /></button>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}
