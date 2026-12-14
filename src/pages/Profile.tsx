import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ageFrom, bmi, db, DEFAULT_PROFILE, exportData, importData, MEASURES, saveProfile, uid,
  type BodyLog, type Profile as P,
} from '../db'
import { Choice, TrainingFields } from '../components/fields'
import { PREMIUM_SALES, usePremium } from '../cloud/premium'
import { AdminPanel } from '../components/AdminPanel'
import { Drawer, emptyHealth, GoalsDetailEditor, InjuriesEditor, ParqEditor } from '../components/health'
import { BUILD_ID } from '../pwa-update'
import { AccountCard } from '../components/account'
import { GymMachinesPicker } from '../components/machines'
import { useConsent } from '../components/ConsentBanner'
import { analyticsAvailable, setConsent } from '../cloud/analytics'
import { useGame, useProfile } from '../hooks'
import { SEXES } from '../options'
import { fmtDate, Icon, Modal } from '../ui'

const tooltipStyle = { background: '#222733', border: '1px solid #2c3240', borderRadius: 10, color: '#eef0f4' }
const num = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')))

function bmiLabel(v: number) {
  if (v < 18.5) return 'Abaixo do peso'
  if (v < 25) return 'Peso normal'
  if (v < 30) return 'Sobrepeso'
  return 'Obesidade'
}

export default function Profile() {
  const stored = useProfile()
  if (stored === undefined) return null
  return <ProfileInner initial={stored ?? DEFAULT_PROFILE} />
}

function ProfileInner({ initial }: { initial: P }) {
  const nav = useNavigate()
  const premSt = usePremium()
  const premium = premSt?.ativo && premSt.ate > Date.now() ? premSt : null
  const game = useGame()
  const [p, setP] = useState<P>(initial)
  const logs = useLiveQuery(() => db.bodyLogs.orderBy('date').toArray(), []) ?? []
  const [logging, setLogging] = useState<BodyLog | 'new' | null>(null)
  const [machines, setMachines] = useState(false)
  const gymCount = useProfile()?.gymMachines?.length ?? 0
  const consent = useConsent()
  const fileRef = useRef<HTMLInputElement>(null)

  const set = <K extends keyof P>(k: K, v: P[K]) => { setP((x) => ({ ...x, [k]: v })); saveProfile({ [k]: v } as Partial<P>) }

  const health = p.health ?? emptyHealth()

  const withWeight = logs.filter((l) => l.weight)
  const last = withWeight[withWeight.length - 1]
  const first = withWeight[0]
  const age = ageFrom(p.birthDate)
  const imc = bmi(last?.weight, p.heightCm)
  const diff = last && first && last !== first ? last.weight! - first.weight! : undefined
  const toGoal = last?.weight && p.weightGoal ? p.weightGoal - last.weight : undefined

  const doExport = async () => {
    const blob = new Blob([JSON.stringify(await exportData(), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `forge-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const doImport = async (f: File) => {
    try { await importData(JSON.parse(await f.text())); alert('Backup importado!') }
    catch (err) { alert('Não foi possível importar: ' + (err as Error).message) }
  }

  return (
    <>
      <div className="page-head">
        <div className="row" style={{ gap: 14 }}>
          <div className="avatar big">{(p.name || '?').slice(0, 1).toUpperCase()}</div>
          <div>
            <h1>{p.name || 'Seu perfil'}</h1>
            <div className="sub">
              {[age && `${age} anos`, p.heightCm && `${p.heightCm} cm`, last?.weight && `${last.weight} kg`].filter(Boolean).join(' · ') || 'Complete seus dados abaixo'}
            </div>
          </div>
        </div>
        {game && (
          <div className="rank" style={{ color: game.level.rank.color, borderColor: game.level.rank.color + '66' }}>
            FOR {game.level.level} · VIG {game.vig.level}
          </div>
        )}
      </div>

      <AccountCard />

      {premSt?.admin && (
        <Drawer title="🛠️ Admin" sub="Dar Premium de cortesia">
          <AdminPanel />
        </Drawer>
      )}

      {(PREMIUM_SALES || premium) && <div className="card click row" onClick={() => nav('/premium')} style={premium ? { borderColor: 'var(--accent)' } : undefined}>
        <span style={{ fontSize: '1.5rem' }}>👑</span>
        <div className="spacer">
          <strong>{premium ? 'Você é Premium' : 'FORGE Premium'}</strong>
          <div className="small muted">{premium ? (premium.ate > Date.UTC(2099, 0, 1) ? 'Sem prazo' : `Válido até ${new Date(premium.ate).toLocaleDateString('pt-BR')}`) : 'Sem anúncios, IA sem vídeos e selo no ranking'}</div>
        </div>
        <span className="muted">›</span>
      </div>}

      {/* Corpo */}
      <Drawer title="⚖️ Corpo e medidas" sub="Peso, IMC, meta e medidas" open>
      <div className="grid-stats">
        <div className="stat"><div className="v">{last?.weight ? `${last.weight} kg` : '—'}</div><div className="l">Peso atual</div></div>
        <div className="stat">
          <div className="v">{diff !== undefined ? `${diff > 0 ? '+' : ''}${diff.toFixed(1)} kg` : '—'}</div>
          <div className="l">Desde o 1º registro</div>
        </div>
        <div className="stat"><div className="v">{imc ? imc.toFixed(1) : '—'}</div><div className="l">IMC{imc ? ` · ${bmiLabel(imc)}` : ''}</div></div>
        <div className="stat">
          <div className="v">{toGoal !== undefined ? (Math.abs(toGoal) < 0.1 ? '🎯' : `${Math.abs(toGoal).toFixed(1)} kg`) : '—'}</div>
          <div className="l">{toGoal === undefined ? 'Meta de peso' : Math.abs(toGoal) < 0.1 ? 'Meta atingida!' : toGoal < 0 ? `A perder até ${p.weightGoal} kg` : `A ganhar até ${p.weightGoal} kg`}</div>
        </div>
      </div>

      <div className="card stack" style={{ marginTop: 12 }}>
        <div className="row">
          <h3 className="spacer">Medidas</h3>
          <button className="btn primary sm" onClick={() => setLogging('new')}><Icon.plus /> Registrar</button>
        </div>
        {withWeight.length >= 2 && (
          <div style={{ height: 200, marginLeft: -12 }}>
            <ResponsiveContainer>
              <LineChart data={withWeight.map((l) => ({ data: fmtDate(l.date), peso: l.weight }))}>
                <CartesianGrid stroke="#2c3240" vertical={false} />
                <XAxis dataKey="data" stroke="#8d95a6" fontSize={11} tickLine={false} />
                <YAxis stroke="#8d95a6" fontSize={11} tickLine={false} axisLine={false} width={40} domain={['dataMin - 2', 'dataMax + 2']} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="peso" name="Peso (kg)" stroke="#ff6b2c" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {!logs.length && <p className="small muted" style={{ margin: 0 }}>Registre seu peso e medidas para acompanhar a evolução do corpo.</p>}
        <div className="list">
          {[...logs].reverse().slice(0, 8).map((l) => (
            <div key={l.id} className="list-item pick" onClick={() => setLogging(l)}>
              <div className="avatar">{fmtDate(l.date).split(' ')[0]}</div>
              <div className="spacer small">
                <div style={{ fontWeight: 600 }}>{fmtDate(l.date)}</div>
                <div className="muted">
                  {MEASURES.filter((m) => l[m.key] != null).map((m) => `${m.label} ${l[m.key]}${m.unit}`).join(' · ')}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      </Drawer>

      {/* Dados pessoais */}
      <Drawer title="👤 Dados pessoais" sub="Nome, sexo, nascimento e altura">
      <div className="stack">
        <label className="field">Nome
          <input className="input" defaultValue={p.name} onBlur={(e) => set('name', e.target.value.trim())} />
        </label>
        <div className="field">Sexo<Choice options={SEXES} value={p.sex as typeof SEXES[number]} onChange={(v) => set('sex', v)} /></div>
        <div className="grid-2">
          <label className="field">Nascimento
            <input className="input" type="date" defaultValue={p.birthDate} onChange={(e) => set('birthDate', e.target.value || undefined)} />
          </label>
          <label className="field">Altura (cm)
            <input className="input" type="number" inputMode="numeric" defaultValue={p.heightCm} onBlur={(e) => set('heightCm', num(e.target.value))} />
          </label>
        </div>
      </div>

      </Drawer>

      {/* Objetivos */}
      <Drawer title="🎯 Objetivos" sub="Metas, prazo, motivação e preferências">
        <GoalsDetailEditor h={health} set={(patch) => set('health', { ...health, ...patch })}
          weightGoal={p.weightGoal} setWeightGoal={(v) => set('weightGoal', v)} focus={p.focus} setFocus={(v) => set('focus', v)} />
      </Drawer>

      {/* Saúde */}
      <Drawer title="🩹 Saúde, lesões e dores" sub={health.injuries.length ? `${health.injuries.length} região(ões) informada(s)` : 'Ajuda a IA a montar treinos seguros'}>
        <InjuriesEditor value={health.injuries} onChange={(v) => set('health', { ...health, injuries: v })} />
        <h3 style={{ margin: '8px 0 0' }}>Prontidão para o exercício</h3>
        <ParqEditor value={health.parq} onChange={(v) => set('health', { ...health, parq: v })} />
        <p className="small muted" style={{ margin: 0 }}>Estas informações ficam no seu aparelho (e na sua conta, se sincronizar) e só orientam a IA. Não substituem avaliação médica.</p>
      </Drawer>

      {/* Treino */}
      <Drawer title="🏋️ Treino e academia" sub="Rotina, local, equipamentos e máquinas">
      <div className="stack">
        <TrainingFields p={p} set={set} />
        <div className="row wrap">
          <button className="btn primary" onClick={() => nav('/academia/passeio')}>🚶 {p.gymTourAt ? 'Refazer o passeio pela academia' : 'Fazer o passeio pela academia'}</button>
          <button className="btn" onClick={() => setMachines(true)}>🏋️ Máquinas ({gymCount})</button>
        </div>
        {p.gymTourAt && <p className="small muted" style={{ margin: 0 }}>{p.gymName ? `${p.gymName} · ` : ''}mapeada em {new Date(p.gymTourAt).toLocaleDateString('pt-BR')}</p>}
        <p className="small muted" style={{ margin: 0 }}>Essas informações orientam a IA e definem sua meta semanal na aba Evolução.</p>
      </div>

      </Drawer>

      {/* Dados */}
      <Drawer title="💾 Seus dados" sub="Backup, privacidade e boas-vindas">
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>
          Os dados ficam salvos neste aparelho e, se você entrou na conta, também na nuvem. O backup é uma cópia extra em arquivo.
        </p>
        <div className="row wrap">
          <button className="btn" onClick={doExport}>Exportar backup</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Importar backup</button>
          <button className="btn ghost" onClick={() => nav('/bem-vindo')}>Refazer boas-vindas</button>
        </div>
        {analyticsAvailable && (
          <label className="row small" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={consent === 'granted'} onChange={(e) => setConsent(e.target.checked ? 'granted' : 'denied')} />
            Compartilhar estatísticas de uso anônimas (Google Analytics). Treinos, medidas e saúde nunca são enviados.
          </label>
        )}
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
      </div>
      </Drawer>

      {machines && <GymMachinesPicker onClose={() => setMachines(false)} />}
      {logging && <LogForm log={logging === 'new' ? null : logging} last={last} onClose={() => setLogging(null)} />}
      <p className="small muted" style={{ textAlign: 'center', margin: '24px 0 8px' }}>FORGE · versão {BUILD_ID.slice(0, 7)}</p>
    </>
  )
}

function LogForm({ log, last, onClose }: { log: BodyLog | null; last?: BodyLog; onClose: () => void }) {
  const today = new Date(); const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const [date, setDate] = useState(iso(log ? new Date(log.date) : today))
  const [vals, setVals] = useState<Record<string, string>>(
    Object.fromEntries(MEASURES.map((m) => [m.key, log?.[m.key] != null ? String(log[m.key]) : ''])),
  )
  const save = async () => {
    const ts = new Date(date + 'T12:00:00').getTime()
    // Um registro por dia: se já existe um nesse dia, completa o existente
    const sameDay = log ? undefined : (await db.bodyLogs.toArray()).find((l) => new Date(l.date).toDateString() === new Date(ts).toDateString())
    const entry: BodyLog = { ...(sameDay ?? {}), id: log?.id ?? sameDay?.id ?? uid(), date: ts, updatedAt: Date.now() }
    MEASURES.forEach((m) => { const v = num(vals[m.key as string]); if (v !== undefined && !Number.isNaN(v)) (entry as unknown as Record<string, number>)[m.key] = v })
    await db.bodyLogs.put(entry); onClose()
  }
  const remove = async () => { if (log && confirm('Excluir este registro?')) { await db.bodyLogs.delete(log.id); onClose() } }

  return (
    <Modal title={log ? 'Editar medidas' : 'Registrar medidas'} onClose={onClose}
      footer={<div className="row">
        {log && <button className="btn danger" onClick={remove}><Icon.trash /></button>}
        <button className="btn primary block" onClick={save} disabled={!MEASURES.some((m) => vals[m.key as string])}>Salvar</button>
      </div>}>
      <div className="stack">
        <label className="field">Data<input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <div className="grid-2">
          {MEASURES.map((m) => (
            <label key={m.key} className="field">{m.label} ({m.unit})
              <input className="input" type="number" inputMode="decimal" step="0.1" value={vals[m.key as string]}
                placeholder={last?.[m.key] != null ? String(last[m.key]) : ''}
                onChange={(e) => setVals({ ...vals, [m.key]: e.target.value })} />
            </label>
          ))}
        </div>
        <p className="small muted" style={{ margin: 0 }}>Preencha só o que mediu. Os números em cinza são do último registro.</p>
      </div>
    </Modal>
  )
}
