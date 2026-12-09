import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db, doneSets, sessionVolume, startSession, type Plan, type Workout } from '../db'
import { fmtDate, fmtDuration, fmtKg, Icon, useExerciseMap } from '../ui'
import { createPlan } from './Plans'
import { useGame, useProfile } from '../hooks'
import { track } from '../cloud/analytics'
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
    const i = last ? plan.workouts.findIndex((w) => w.id === last.workoutId) : -1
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

  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="tab-title">{greet}{profile?.name ? `, ${profile.name.split(' ')[0]}` : ''} 💪</h1>
          <div className="sub">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
      </div>

      {game && (
        <div className="card click week-summary" onClick={() => nav('/evolucao')} style={{ marginBottom: 16 }}>
          <div className="row">
            <div className="spacer">
              <div className="small muted" style={{ fontWeight: 700 }}>ESTA SEMANA</div>
              <div style={{ fontWeight: 800, fontSize: '1.3rem' }}>
                {game.week.thisWeekCount}/{game.goal} treinos {game.week.thisWeekCount >= game.goal ? '✅' : ''}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 800 }}>{game.week.streak > 0 ? `🔥 ${game.week.streak}` : '—'}</div>
              <div className="small muted">sequência</div>
            </div>
            <div style={{ textAlign: 'right', marginLeft: 12 }}>
              <div style={{ fontWeight: 800, color: game.level.rank.color }}>Nv {game.level.level}</div>
              <div className="small muted">{game.level.rank.name}</div>
            </div>
          </div>
          <div className="progress-bar" style={{ marginTop: 12 }}>
            <div style={{ width: `${Math.min(100, (game.week.thisWeekCount / game.goal) * 100)}%` }} />
          </div>
        </div>
      )}

      <FreeAiInvite />
      {open && (
        <div className="card click" style={{ borderColor: 'var(--accent)', marginBottom: 16 }} onClick={() => nav(open.forge ? `/forge/sessao/${open.id}` : `/treino/${open.id}`)}>
          <div className="row">
            <div className="spacer">
              <div className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>{open.forge ? '🔥 MODO FORGE EM ANDAMENTO' : 'EM ANDAMENTO'}</div>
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
          <button className="btn" style={{ marginTop: 10, marginLeft: 8 }} onClick={() => nav('/fichas/ia')}>✨ Montar com IA</button>
        </div>
      ) : (
        <>
          {nextIdx >= 0 && !open && (() => {
            const w = plan.workouts[nextIdx]
            const muscles = [...new Set(w.items.map((it) => exMap.get(it.exerciseId)?.muscle).filter(Boolean))]
            return (
              <div className="card next-hero">
                <div className="small" style={{ fontWeight: 800, letterSpacing: '.1em', color: 'var(--accent)' }}>PRÓXIMO TREINO</div>
                <h2 style={{ fontSize: '1.45rem', margin: '4px 0' }}>{w.name}</h2>
                <div className="small muted">{w.items.length} exercícios · {w.items.reduce((a, it) => a + it.sets, 0)} séries{muscles.length ? ` · ${muscles.join(', ')}` : ''}</div>
                <div className="row" style={{ marginTop: 14 }}>
                  <button className="btn primary spacer" style={{ minHeight: 52, fontSize: '1.05rem' }} onClick={() => start(plan, w)}>
                    <Icon.play /> Executar
                  </button>
                  <button className="btn forge-btn" style={{ minHeight: 52 }} onClick={() => nav(`/forge/${plan.id}/${w.id}`)}>🔥 FORGE</button>
                </div>
              </div>
            )
          })()}
          <div className="section-title">{plan.name}</div>
          <div className="grid-2">
            {plan.workouts.map((w, i) => {
              const muscles = [...new Set(w.items.map((it) => exMap.get(it.exerciseId)?.muscle).filter(Boolean))]
              return (
                <div key={w.id} className="card" style={i === nextIdx ? { borderColor: 'var(--accent)' } : undefined}>
                  <div className="row">
                    <h2 className="spacer">{w.name}</h2>
                    {i === nextIdx && <span className="tag accent">próximo</span>}
                  </div>
                  <div className="small muted" style={{ margin: '4px 0 12px' }}>
                    {w.items.length} exercícios{muscles.length ? ` · ${muscles.join(', ')}` : ''}
                  </div>
                  <div className="row">
                    <button className={'btn spacer' + (i === nextIdx ? ' primary' : '')} disabled={!w.items.length} onClick={() => start(plan, w)}>
                      <Icon.play /> Iniciar treino
                    </button>
                    <button className="btn forge-btn" disabled={!w.items.length} onClick={() => {
                      if (open && !confirm('Há um treino em andamento. Começar outro mesmo assim?')) return
                      nav(`/forge/${plan.id}/${w.id}`)
                    }}>🔥 FORGE</button>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {finished.length > 0 && (
        <>
          <div className="section-title">Últimos treinos</div>
          <div className="card" style={{ padding: '4px 14px' }}>
            <div className="list">
              {finished.slice(0, 6).map((s) => (
                <div key={s.id} className="list-item pick" onClick={() => nav(`/sessao/${s.id}`)}>
                  <div className="avatar">{fmtDate(s.startedAt).split(' ')[0]}</div>
                  <div className="spacer">
                    <div style={{ fontWeight: 600 }}>{s.workoutName}</div>
                    <div className="small muted">
                      {fmtDate(s.startedAt)} · {fmtDuration(s.finishedAt! - s.startedAt)} · {doneSets(s)} séries · {fmtKg(sessionVolume(s))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  )
}
