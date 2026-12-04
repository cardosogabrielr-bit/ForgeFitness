import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getProfile, saveProfile } from '../db'
import {
  DUMBBELL_MAX, equipmentFromGym, FREE_ITEMS, freeById, LOAD_LABEL, machineById, TOUR_ZONES,
} from '../data/maquinas'
import { Icon } from '../ui'

/* Passeio pela academia: o aluno anda pelas áreas e marca o que existe. */

export default function GymTour() {
  const nav = useNavigate()
  const [step, setStep] = useState(-1) // -1 = abertura; TOUR_ZONES.length = resumo
  const [machines, setMachines] = useState<string[]>([])
  const [free, setFree] = useState<string[]>([])
  const [dumbbellMax, setDumbbellMax] = useState<number | undefined>()
  const [gymName, setGymName] = useState('')
  const [visited, setVisited] = useState<Set<string>>(new Set())
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    getProfile().then((p) => {
      setMachines(p?.gymMachines ?? []); setFree(p?.gymFree ?? [])
      setDumbbellMax(p?.dumbbellMax); setGymName(p?.gymName ?? ''); setLoaded(true)
    })
  }, [])
  if (!loaded) return null

  const zone = TOUR_ZONES[step]
  const summary = step === TOUR_ZONES.length
  const toggle = (kind: 'm' | 'f', id: string) => {
    const [list, setList] = kind === 'm' ? [machines, setMachines] : [free, setFree]
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  }
  const zoneIds = (z = zone) => ({ m: z?.machines ?? [], f: z?.free ?? [] })
  const markAll = (on: boolean) => {
    const { m, f } = zoneIds()
    setMachines((x) => (on ? [...new Set([...x, ...m])] : x.filter((id) => !m.includes(id))))
    setFree((x) => (on ? [...new Set([...x, ...f])] : x.filter((id) => !f.includes(id))))
  }
  const next = () => { if (zone) setVisited((v) => new Set(v).add(zone.id)); setStep(step + 1); window.scrollTo({ top: 0 }) }
  const equipment = equipmentFromGym(machines, free)

  const save = async (dest: string) => {
    await saveProfile({
      gymMachines: machines, gymFree: free, dumbbellMax: free.includes('halteres') ? dumbbellMax : undefined,
      gymName: gymName.trim() || undefined, equipment, gymTourAt: Date.now(),
    })
    import('../cloud/analytics').then((m) => m.track('gym_tour_complete', { machines: machines.length, free_items: free.length }))
    nav(dest, { replace: true })
  }

  /* ---------- Abertura ---------- */
  if (step === -1) {
    return (
      <div className="tour">
        <div className="row" style={{ marginBottom: 12 }}>
          <button className="btn ghost sm" onClick={() => nav(-1)}><Icon.back /> Voltar</button>
        </div>
        <div className="tour-hero">🚶</div>
        <h1>Passeio pela academia</h1>
        <p className="muted">Ande pela sua academia e marque o que encontrar em cada área. Leva uns 3 minutos e deixa a IA e as sugestões do app alinhadas com o que você tem de verdade.</p>
        <label className="field" style={{ marginTop: 8 }}>Nome da academia (opcional)
          <input className="input" value={gymName} onChange={(e) => setGymName(e.target.value)} placeholder="Ex.: Smart Fit Paulista, academia do prédio…" />
        </label>
        <div className="tour-zones-preview">
          {TOUR_ZONES.map((z, i) => <div key={z.id}><span>{z.icon}</span>{i + 1}. {z.title}</div>)}
        </div>
        {(machines.length > 0 || free.length > 0) && <p className="small muted">Você já marcou {machines.length + free.length} itens antes: eles vêm selecionados.</p>}
        <button className="btn primary block forge-ignite" onClick={() => setStep(0)}>Começar o passeio</button>
      </div>
    )
  }

  /* ---------- Resumo ---------- */
  if (summary) {
    return (
      <div className="tour">
        <div className="tour-hero">🏁</div>
        <h1>{gymName.trim() || 'Sua academia'} mapeada!</h1>
        <div className="forge-stakes" style={{ margin: '12px 0' }}>
          <div><strong>{machines.length}</strong><span>máquinas</span></div>
          <div><strong>{free.length}</strong><span>pesos livres e acessórios</span></div>
          <div><strong>{free.includes('halteres') && dumbbellMax ? `${dumbbellMax}${dumbbellMax >= 50 ? '+' : ''} kg` : '—'}</strong><span>halter mais pesado</span></div>
        </div>
        <div className="card stack">
          <h3>Equipamento disponível</h3>
          <div className="row wrap">{equipment.map((e) => <span key={e} className="tag accent">{e}</span>)}</div>
          <p className="small muted" style={{ margin: 0 }}>Deduzido do que você marcou. Ele vai para o seu perfil e orienta a IA.</p>
        </div>
        {TOUR_ZONES.map((z) => {
          const ms = (z.machines ?? []).filter((id) => machines.includes(id)).map((id) => machineById.get(id)!.name)
          const fs = (z.free ?? []).filter((id) => free.includes(id)).map((id) => freeById.get(id)!.name)
          const items = [...fs, ...ms]
          return (
            <div key={z.id} className="tour-sum-row" onClick={() => setStep(TOUR_ZONES.indexOf(z))}>
              <span className="tour-sum-ico">{z.icon}</span>
              <div className="spacer">
                <div style={{ fontWeight: 650 }}>{z.title}</div>
                <div className="small muted">{items.length ? items.join(', ') : visited.has(z.id) ? 'Nada marcado' : 'Não visitada'}</div>
              </div>
              <span className="small" style={{ color: 'var(--accent)' }}>Editar</span>
            </div>
          )
        })}
        <button className="btn primary block forge-ignite" onClick={() => save('/fichas/ia')}>✨ Salvar e montar ficha com IA</button>
        <button className="btn block" style={{ marginTop: 10 }} onClick={() => save('/perfil')}>Salvar minha academia</button>
      </div>
    )
  }

  /* ---------- Área ---------- */
  const { m, f } = zoneIds()
  const marked = m.filter((id) => machines.includes(id)).length + f.filter((id) => free.includes(id)).length
  return (
    <div className="tour">
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="btn ghost sm" onClick={() => setStep(step - 1)}><Icon.back /> {step === 0 ? 'Início' : 'Área anterior'}</button>
        <div className="spacer" />
        <span className="small muted">Área {step + 1} de {TOUR_ZONES.length}</span>
      </div>
      <div className="forge-progress" style={{ marginBottom: 16 }}><div style={{ width: `${(step / TOUR_ZONES.length) * 100}%` }} /></div>

      <div className="row" style={{ gap: 12, alignItems: 'center' }}>
        <div className="tour-zone-ico">{zone.icon}</div>
        <div>
          <h1 style={{ fontSize: '1.5rem' }}>{zone.title}</h1>
          <div className="small muted">{zone.hint} Toque no que existir.</div>
        </div>
      </div>

      <div className="row" style={{ margin: '14px 0 10px' }}>
        <span className="small"><strong>{marked}</strong> <span className="muted">de {m.length + f.length} marcados</span></span>
        <div className="spacer" />
        <button className="btn sm ghost" onClick={() => markAll(true)}>Marcar todos</button>
        <button className="btn sm ghost" onClick={() => markAll(false)}>Limpar</button>
      </div>

      <div className="tour-grid">
        {f.map((id) => {
          const it = FREE_ITEMS.find((x) => x.id === id)!
          const on = free.includes(id)
          return (
            <button key={id} className={'tour-tile' + (on ? ' on' : '')} onClick={() => toggle('f', id)} aria-pressed={on}>
              <span className="tour-tile-ico">{it.icon}</span>
              <span className="tour-tile-name">{it.name}</span>
              <span className="tour-check">{on ? '✓' : ''}</span>
            </button>
          )
        })}
        {m.map((id) => {
          const it = machineById.get(id)!
          const on = machines.includes(id)
          return (
            <button key={id} className={'tour-tile' + (on ? ' on' : '')} onClick={() => toggle('m', id)} aria-pressed={on}>
              <span className="tour-tile-ico">{it.icon}</span>
              <span className="tour-tile-name">{it.name}</span>
              <span className="tour-tile-sub">{LOAD_LABEL[it.load]}</span>
              <span className="tour-check">{on ? '✓' : ''}</span>
            </button>
          )
        })}
      </div>

      {zone.free?.includes('halteres') && free.includes('halteres') && (
        <div className="card stack" style={{ marginTop: 12 }}>
          <div className="field">Até quantos kg vão os halteres?
            <div className="row wrap">
              {DUMBBELL_MAX.map((v) => (
                <button key={v} className={'chip' + (dumbbellMax === v ? ' on' : '')} onClick={() => setDumbbellMax(v)}>
                  até {v}{v >= 50 ? '+' : ''} kg
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="tour-footer">
        {marked === 0 && <button className="btn" onClick={next}>Nenhum aqui</button>}
        <button className="btn primary spacer" style={{ minHeight: 54 }} onClick={next}>
          {step === TOUR_ZONES.length - 1 ? 'Ver resumo' : `Próxima área: ${TOUR_ZONES[step + 1].title}`}
        </button>
      </div>
    </div>
  )
}
