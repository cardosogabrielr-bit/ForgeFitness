import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, DEFAULT_PROFILE, getProfile, saveProfile, uid, type Profile } from '../db'
import { emptyHealth, GoalsDetailEditor, InjuriesEditor, ParqEditor } from '../components/health'
import { Choice, MultiChoice } from '../components/fields'
import { DAYS, EQUIP, EXPERIENCE, GOAL_HINT, GOALS, LEVELS, LOCATIONS, MINUTES, SEXES } from '../options'
import { Ico, Icon, Modal } from '../ui'
import { LoginPanel, useCloud } from '../components/account'
import { onboarding, useProfile } from '../hooks'

interface Draft extends Profile { weight?: number }

const LEVEL_BY_EXPERIENCE: Record<string, string> = {
  'Nunca treinei': 'Iniciante', 'Menos de 6 meses': 'Iniciante', '6 meses a 2 anos': 'Intermediário', 'Mais de 2 anos': 'Avançado',
}
const EQUIP_BY_LOCATION: Record<string, string[]> = {
  Academia: ['Barra', 'Halteres', 'Máquina', 'Polia', 'Smith', 'Peso corporal'],
  Casa: ['Halteres', 'Peso corporal', 'Elástico'],
  'Academia e casa': ['Barra', 'Halteres', 'Máquina', 'Polia', 'Smith', 'Peso corporal', 'Elástico'],
}

export default function Onboarding() {
  const nav = useNavigate()
  const [d, setD] = useState<Draft>({ ...DEFAULT_PROFILE })
  const [step, setStep] = useState(0)
  const [login, setLogin] = useState(false)
  const cloud = useCloud()
  const live = useProfile()
  // Entrou numa conta que já tem perfil completo: pula o onboarding
  useEffect(() => {
    if (cloud.user && cloud.status === 'synced' && live?.onboardedAt && step === 0) nav('/', { replace: true })
  }, [cloud.user, cloud.status, live?.onboardedAt, step, nav])
  useEffect(() => { getProfile().then((p) => p && setD((x) => ({ ...x, ...p }))) }, [])
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const num = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')))

  const [mode, setMode] = useState<'rapido' | 'completo'>('rapido')
  const health = d.health ?? emptyHealth()
  const setHealth = (patch: Partial<typeof health>) => set('health', { ...health, ...patch })

  const allSteps: { title: string; sub?: string; body: ReactNode; valid?: boolean; optional?: boolean; only?: 'rapido' | 'completo' }[] = [
    {
      title: 'Bem-vindo ao FORGE',
      sub: 'Vamos montar seu perfil. Escolha o rápido (1 minuto) ou o completo (uns 4 minutos), que inclui lesões, dores e objetivos em detalhe para a IA montar treinos mais seguros. Dá para mudar tudo depois no Perfil.',
      body: (
        <>
          <div className="hero-emblem"><img src="./favicon.svg" alt="" /></div>
          {cloud.status !== 'off' && !cloud.user && (
            <button className="btn ghost block" onClick={() => setLogin(true)}>Já tenho conta: entrar</button>
          )}
          {cloud.user && <p className="small muted" style={{ textAlign: 'center', margin: 0 }}>Conectado como {cloud.user.email}. Buscando seus dados…</p>}
        </>
      ),
    },
    {
      title: 'Como podemos te chamar?',
      body: <input className="input big" autoFocus placeholder="Seu nome" value={d.name} onChange={(e) => set('name', e.target.value)} />,
      valid: d.name.trim().length > 0,
    },
    {
      title: 'Um pouco sobre você',
      sub: 'Usamos para calcular IMC e calibrar a intensidade.',
      optional: true,
      body: (
        <div className="stack">
          <div className="field">Sexo<Choice options={SEXES} value={d.sex as typeof SEXES[number]} onChange={(v) => set('sex', v)} /></div>
          <label className="field">Data de nascimento<input className="input" type="date" value={d.birthDate ?? ''} onChange={(e) => set('birthDate', e.target.value || undefined)} /></label>
          <div className="grid-2">
            <label className="field">Altura (cm)<input className="input" type="number" inputMode="numeric" value={d.heightCm ?? ''} onChange={(e) => set('heightCm', num(e.target.value))} /></label>
            <label className="field">Peso atual (kg)<input className="input" type="number" inputMode="decimal" step="0.1" value={d.weight ?? ''} onChange={(e) => set('weight', num(e.target.value))} /></label>
          </div>
        </div>
      ),
    },
    {
      title: 'Qual é o seu objetivo principal?',
      body: (
        <div className="stack" style={{ gap: 8 }}>
          {GOALS.map((g) => (
            <button key={g} className={'option' + (d.goal === g ? ' on' : '')} onClick={() => set('goal', g)}>
              <strong>{g}</strong><span>{GOAL_HINT[g]}</span>
            </button>
          ))}
          {(d.goal === 'Emagrecimento e condicionamento' || d.goal === 'Hipertrofia') && (
            <label className="field" style={{ marginTop: 6 }}>Meta de peso (kg) — opcional
              <input className="input" type="number" inputMode="decimal" step="0.1" value={d.weightGoal ?? ''} onChange={(e) => set('weightGoal', num(e.target.value))} />
            </label>
          )}
        </div>
      ),
    },
    {
      title: 'Há quanto tempo você treina?',
      body: (
        <div className="stack" style={{ gap: 8 }}>
          {EXPERIENCE.map((x) => (
            <button key={x} className={'option' + (d.experience === x ? ' on' : '')}
              onClick={() => setD((c) => ({ ...c, experience: x, level: LEVEL_BY_EXPERIENCE[x] }))}>
              <strong>{x}</strong>
            </button>
          ))}
          <div className="field" style={{ marginTop: 6 }}>Nível sugerido<Choice options={LEVELS} value={d.level} onChange={(v) => set('level', v)} /></div>
        </div>
      ),
      valid: !!d.experience,
    },
    {
      title: 'Sua rotina',
      sub: 'Isso vira sua meta semanal: bater a meta mantém sua sequência acesa',
      body: (
        <div className="stack">
          <div className="field">Treinos por semana<Choice options={DAYS} value={d.daysPerWeek} onChange={(v) => set('daysPerWeek', v)} /></div>
          <div className="field">Tempo por treino<Choice options={MINUTES} value={d.minutes} fmt={(v) => `${v} min`} onChange={(v) => set('minutes', v)} /></div>
        </div>
      ),
    },
    {
      title: 'Onde você treina?',
      body: (
        <div className="stack">
          <Choice options={LOCATIONS} value={d.location} onChange={(v) => setD((c) => ({ ...c, location: v, equipment: EQUIP_BY_LOCATION[v] }))} />
          <div className="field">Equipamento disponível<MultiChoice options={EQUIP} value={d.equipment} onChange={(v) => set('equipment', v)} /></div>
        </div>
      ),
      valid: d.equipment.length > 0,
    },
    {
      title: 'Seus objetivos em detalhe',
      sub: 'Quanto mais claro o objetivo, melhor a ficha.',
      optional: true, only: 'completo',
      body: <GoalsDetailEditor h={health} set={setHealth} weightGoal={d.weightGoal} setWeightGoal={(v) => set('weightGoal', v)} focus={d.focus} setFocus={(v) => set('focus', v)} />,
    },
    {
      title: 'Lesões, dores ou cirurgias?',
      sub: 'Marque as regiões que incomodam hoje ou que já tiveram problema. A IA evita os movimentos que pioram.',
      optional: true, only: 'completo',
      body: <InjuriesEditor value={health.injuries} onChange={(v) => setHealth({ injuries: v })} />,
    },
    {
      title: 'Sua saúde',
      sub: 'Perguntas rápidas de prontidão para o exercício (PAR-Q).',
      optional: true, only: 'completo',
      body: <ParqEditor value={health.parq} onChange={(v) => setHealth({ parq: v })} />,
    },
    {
      title: 'Algo mais que a IA deva saber?',
      optional: true, only: 'completo',
      body: (
        <label className="field">Observações livres
          <textarea className="input" placeholder="Ex.: trabalho sentado o dia todo, treino em jejum, tenho só 40 min às terças…" value={d.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>
      ),
    },
    {
      title: 'Algo a considerar?',
      sub: 'Opcional, mas ajuda a IA a montar um treino seguro para você.',
      optional: true, only: 'rapido',
      body: (
        <div className="stack">
          <label className="field">Quer priorizar algum músculo?
            <input className="input" placeholder="Ex.: glúteos, costas, braços…" value={d.focus} onChange={(e) => set('focus', e.target.value)} />
          </label>
          <label className="field">Lesões, dores ou limitações
            <input className="input" placeholder="Ex.: joelho esquerdo, hérnia lombar…" value={d.restrictions} onChange={(e) => set('restrictions', e.target.value)} />
          </label>
        </div>
      ),
    },
  ]

  const steps = allSteps.filter((x) => !x.only || x.only === mode)

  const finish = async (dest: string) => {
    const { weight, ...profile } = d
    const prev = await getProfile()
    const h = mode === 'completo' ? { ...health, completedAt: Date.now() } : profile.health
    await saveProfile({ ...profile, health: h, name: profile.name.trim(), onboardedAt: prev?.onboardedAt ?? Date.now() })
    if (weight) {
      const today = (await db.bodyLogs.toArray()).find((l) => new Date(l.date).toDateString() === new Date().toDateString())
      await db.bodyLogs.put({ ...(today ?? {}), id: today?.id ?? uid(), date: today?.date ?? Date.now(), weight, updatedAt: Date.now() })
    }
    onboarding.done = true
    import('../cloud/analytics').then((m) => m.track('tutorial_complete'))
    nav(dest, { replace: true })
  }
  const skip = async () => { await saveProfile({ onboardedAt: Date.now() }); onboarding.done = true; nav('/', { replace: true }) }

  const loginModal = login && (
    <Modal title="Entrar no FORGE" onClose={() => setLogin(false)}>
      <LoginPanel onDone={() => setLogin(false)} />
    </Modal>
  )

  const last = step === steps.length
  const s = steps[step]

  return (
    <div className="onboarding">
      {loginModal}
      <div className="row" style={{ marginBottom: 18 }}>
        {step > 0 && <button className="btn ghost sm" onClick={() => setStep(step - 1)}><Icon.back /> Voltar</button>}
        <div className="spacer" />
        {!last && <button className="btn ghost sm" onClick={skip}>Pular</button>}
      </div>
      <div className="progress-bar" style={{ marginBottom: 28 }}><div style={{ width: `${(step / steps.length) * 100}%` }} /></div>

      {!last ? (
        <div className="stack" key={step} style={{ gap: 18 }}>
          <div>
            <h1>{s.title}</h1>
            {s.sub && <p className="muted" style={{ margin: '8px 0 0' }}>{s.sub}</p>}
          </div>
          {s.body}
          {step === 0 ? (
            <div className="stack" style={{ marginTop: 8 }}>
              <button className="btn primary block" style={{ minHeight: 56 }} onClick={() => { setMode('completo'); setStep(1) }}>
                <Ico n="compass" />Completo · ~4 min<br /><span className="small" style={{ fontWeight: 500 }}>Inclui lesões, dores, saúde e objetivos detalhados</span>
              </button>
              <button className="btn block" style={{ minHeight: 52 }} onClick={() => { setMode('rapido'); setStep(1) }}>
                <Ico n="bolt" />Rápido · ~1 min
              </button>
            </div>
          ) : (
            <button className="btn primary block" style={{ minHeight: 52, marginTop: 8 }} disabled={s.valid === false}
              onClick={() => setStep(step + 1)}>
              {s.optional ? 'Continuar' : 'Próximo'}
            </button>
          )}
        </div>
      ) : (
        <div className="stack" style={{ gap: 18 }}>
          <div className="hero-emblem"><img src="./favicon.svg" alt="" /></div>
          <div>
            <h1>Tudo pronto, {d.name.trim().split(' ')[0]}!</h1>
            <p className="muted" style={{ margin: '8px 0 0' }}>
              Meta: {d.daysPerWeek} treinos por semana · {d.goal.toLowerCase()} · nível {d.level.toLowerCase()}.
            </p>
          </div>
          <button className="btn primary block" style={{ minHeight: 52 }} onClick={() => finish('/fichas/ia')}><Ico n="ai" />Montar minha ficha com IA</button>
          {d.location !== 'Casa' && (
            <button className="btn block" onClick={() => finish('/academia/passeio')}><Ico n="walk" />Mapear minha academia primeiro (3 min)</button>
          )}
          <button className="btn block" onClick={() => finish('/fichas')}>Montar minha ficha manualmente</button>
          <button className="btn ghost block" onClick={() => finish('/')}>Explorar o app primeiro</button>
          {cloud.status !== 'off' && !cloud.user && (
            <button className="btn ghost block" onClick={() => setLogin(true)}>Entrar para sincronizar entre aparelhos</button>
          )}
        </div>
      )}
    </div>
  )
}
