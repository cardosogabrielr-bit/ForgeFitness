import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { doneSets, sessionVolume } from '../db'
import { dayKey, startOfWeek } from '../gamification'
import { useGame } from '../hooks'
import { fmtDuration, fmtKg } from '../ui'
import Progress from './Progress'

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

export default function Journey() {
  const [tab, setTab] = useState<'jornada' | 'graficos'>('jornada')
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="tab-title">Evolução</h1>
          <div className="sub">Sua constância, conquistas e números</div>
        </div>
      </div>
      <div className="seg" style={{ marginBottom: 16 }}>
        <button className={tab === 'jornada' ? 'on' : ''} onClick={() => setTab('jornada')}>Jornada</button>
        <button className={tab === 'graficos' ? 'on' : ''} onClick={() => setTab('graficos')}>Gráficos</button>
      </div>
      {tab === 'jornada' ? <JourneyTab /> : <Progress embedded />}
    </>
  )
}

function JourneyTab() {
  const g = useGame()
  const nav = useNavigate()
  const now = new Date()
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [selected, setSelected] = useState<string | null>(dayKey(Date.now()))

  const byDay = useMemo(() => {
    const m = new Map<string, NonNullable<typeof g>['done']>()
    g?.done.forEach((s) => { const k = dayKey(s.startedAt); m.set(k, [...(m.get(k) ?? []), s]) })
    return m
  }, [g])

  if (!g) return null
  const { level, week, achievements, goal } = g
  const unlocked = achievements.filter((a) => a.unlocked).length

  // Dias da semana atual
  const ws = startOfWeek(Date.now())
  const weekDays = Array.from({ length: 7 }, (_, i) => ws + i * 86400000)

  // Grade do mês
  const first = new Date(month.y, month.m, 1)
  const offset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate()
  const cells = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, i) => {
    const d = i - offset + 1
    return d >= 1 && d <= daysInMonth ? new Date(month.y, month.m, d) : null
  })
  const monthVisits = cells.filter((d) => d && byDay.has(dayKey(d.getTime()))).length
  const maxVol = Math.max(1, ...[...byDay.values()].map((ss) => ss.reduce((a, s) => a + sessionVolume(s), 0)))
  const shift = (n: number) => setMonth(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() } })
  const todayKey = dayKey(Date.now())
  const daySessions = selected ? byDay.get(selected) ?? [] : []

  return (
    <div className="stack" style={{ gap: 14 }}>
      {/* Nível */}
      <div className="card level-card" style={{ ['--rank' as string]: level.rank.color }}>
        <div className="row">
          <div className="level-badge">{level.level}</div>
          <div className="spacer">
            <div className="small muted" style={{ fontWeight: 700 }}>NÍVEL {level.level}</div>
            <h2 style={{ color: level.rank.color }}>{level.rank.name}</h2>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 800, fontSize: '1.2rem' }}>{g.xp.toLocaleString('pt-BR')}</div>
            <div className="small muted">XP total</div>
          </div>
        </div>
        <div className="progress-bar" style={{ marginTop: 14, height: 8 }}>
          <div style={{ width: `${level.max ? 100 : (level.into / level.need) * 100}%`, background: level.rank.color }} />
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>{level.max ? `Nível máximo · ${level.total.toLocaleString('pt-BR')} XP` : `${(level.need - level.into).toLocaleString('pt-BR')} XP para o nível ${level.level + 1} · total ${level.total.toLocaleString('pt-BR')} XP`}</div>
      </div>

      {/* Semana */}
      <div className="grid-2">
        <div className="card">
          <div className="row">
            <h3 className="spacer">Meta da semana</h3>
            <span className={'tag' + (week.thisWeekCount >= goal ? ' accent' : '')}>{week.thisWeekCount}/{goal}</span>
          </div>
          <div className="week-dots">
            {weekDays.map((d, i) => {
              const k = dayKey(d)
              return (
                <div key={k} className={'wd' + (byDay.has(k) ? ' on' : '') + (k === todayKey ? ' today' : '')}>
                  <span>{WEEKDAYS[i]}</span>
                </div>
              )
            })}
          </div>
          <div className="small muted">
            {week.thisWeekCount >= goal ? 'Meta batida! 🎉' : `Faltam ${goal - week.thisWeekCount} treino${goal - week.thisWeekCount > 1 ? 's' : ''} para bater a meta.`}
          </div>
        </div>
        <div className="card streak-card">
          <div className="flame">{week.streak > 0 ? '🔥' : '🪵'}</div>
          <div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, lineHeight: 1 }}>{week.streak}</div>
            <div className="small muted">semana{week.streak === 1 ? '' : 's'} seguida{week.streak === 1 ? '' : 's'} batendo a meta</div>
            <div className="small muted" style={{ marginTop: 4 }}>Recorde: {week.bestStreak} · {week.visits} visitas no total</div>
          </div>
        </div>
      </div>

      {/* Calendário */}
      <div className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <button className="btn icon sm ghost" onClick={() => shift(-1)} aria-label="Mês anterior">‹</button>
          <h3 className="spacer" style={{ textAlign: 'center' }}>{MONTHS[month.m]} {month.y}</h3>
          <button className="btn icon sm ghost" onClick={() => shift(1)} aria-label="Próximo mês">›</button>
        </div>
        <div className="cal">
          {WEEKDAYS.map((w, i) => <div key={i} className="cal-h">{w}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={i} />
            const k = dayKey(d.getTime())
            const ss = byDay.get(k)
            const vol = ss?.reduce((a, s) => a + sessionVolume(s), 0) ?? 0
            const alpha = ss ? 0.35 + 0.65 * Math.min(1, vol / maxVol) : 0
            return (
              <button key={i} className={'cal-d' + (ss ? ' on' : '') + (k === todayKey ? ' today' : '') + (k === selected ? ' sel' : '')}
                style={ss ? { background: `rgba(255,107,44,${alpha})` } : undefined}
                onClick={() => setSelected(k)}>
                {d.getDate()}
              </button>
            )
          })}
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>{monthVisits} visita{monthVisits === 1 ? '' : 's'} em {MONTHS[month.m].toLowerCase()} · cor mais forte = mais volume</div>
        {daySessions.length > 0 && (
          <div className="list" style={{ marginTop: 8 }}>
            {daySessions.map((s) => (
              <div key={s.id} className="list-item pick" onClick={() => nav(`/sessao/${s.id}`)}>
                <div className="spacer">
                  <div style={{ fontWeight: 600 }}>{s.workoutName}</div>
                  <div className="small muted">{fmtDuration(s.finishedAt! - s.startedAt)} · {doneSets(s)} séries · {fmtKg(sessionVolume(s))} · +{g.perSession.get(s.id)?.total ?? 0} XP</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Conquistas */}
      <div className="section-title" style={{ margin: '8px 0 0' }}>Conquistas · {unlocked}/{achievements.length}</div>
      <div className="ach-grid">
        {achievements.map((a) => (
          <div key={a.id} className={'ach' + (a.unlocked ? ' on' : '')}>
            <div className="ach-ico">{a.icon}</div>
            <div className="ach-name">{a.name}</div>
            <div className="ach-desc">{a.desc}</div>
            {!a.unlocked && (
              <div className="progress-bar" style={{ height: 4, marginTop: 8 }}>
                <div style={{ width: `${(a.current / a.target) * 100}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="card small muted">
        <strong style={{ color: 'var(--text)' }}>Como ganhar XP:</strong> 1.000 por treino concluído · 100 por série (200 no modo FORGE 🔥) · 200 a cada tonelada levantada · 800 por recorde pessoal · bônus de 40% sobre as séries ao completar um treino no modo FORGE.
        A meta semanal ({goal} treinos) pode ser mudada no Perfil.
      </div>
    </div>
  )
}
