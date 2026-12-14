import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, MUSCLES, saveProfile, uid, type Exercise, type Muscle } from '../db'
import {
  equipmentOf, LOAD_HINT, LOAD_LABEL, MACHINE_CATEGORIES, MACHINES, machineById,
  type Machine, type MachineMovement,
} from '../data/maquinas'
import { useProfile } from '../hooks'
import { Ico, Icon, Modal } from '../ui'
import { MachinePhoto } from './anatomy'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Exercício da biblioteca que corresponde a um movimento (primeiro ID existente e visível) */
export function resolveMovement(mv: MachineMovement, all: Map<string, Exercise>): Exercise | undefined {
  return mv.ids?.map((id) => all.get(id)).find((e) => e && !e.hidden)
}

/** Máquina associada a um exercício (pela ligação direta ou pelos movimentos do catálogo) */
export function machineOfExercise(ex: Exercise): Machine | undefined {
  if (ex.machineId) return machineById.get(ex.machineId)
  return MACHINES.find((m) => m.movements.some((mv) => mv.ids?.includes(ex.id)))
}

export const settingsText = (ex: Exercise) =>
  Object.entries(ex.settings ?? {}).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ')

/* ---------- Lista de máquinas ---------- */

export function MachineBrowser() {
  const navigate = useNavigate()
  const profile = useProfile()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string | null>(null)
  const [mine, setMine] = useState(false)
  const [open, setOpen] = useState<Machine | null>(null)
  const gym = profile?.gymMachines ?? []
  const customCount = useLiveQuery(async () => {
    const ex = await db.exercises.filter((e) => !!e.machineId).toArray()
    const m = new Map<string, number>(); ex.forEach((e) => m.set(e.machineId!, (m.get(e.machineId!) ?? 0) + 1)); return m
  }, []) ?? new Map()

  const list = MACHINES.filter((m) =>
    (!cat || m.category === cat) && (!mine || gym.includes(m.id)) &&
    (!q || norm([m.name, ...(m.aka ?? [])].join(' ')).includes(norm(q))))

  const toggleGym = (id: string) => saveProfile({ gymMachines: gym.includes(id) ? gym.filter((x) => x !== id) : [...gym, id] })

  return (
    <div className="stack">
      {!profile?.gymTourAt && (
        <button className="tour-banner" onClick={() => navigate('/academia/passeio')}>
          <Ico n="walk" />
          <span><strong>Mapeie sua academia</strong><br /><span className="small muted">Ande pelas áreas e marque o que existe. Leva uns 3 minutos.</span></span>
        </button>
      )}
      <input className="input" placeholder="Buscar máquina… (ex.: leg, cross, hack)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        <button className={'chip' + (cat === null ? ' on' : '')} onClick={() => setCat(null)}>Todas</button>
        {MACHINE_CATEGORIES.map((c) => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(cat === c ? null : c)}>{c}</button>)}
      </div>
      <div className="row">
        <button className={'chip' + (mine ? ' on' : '')} onClick={() => setMine(!mine)}><Ico n="home" />Só da minha academia ({gym.length})</button>
        <span className="small muted">{list.length} máquinas</span>
      </div>
      {mine && !gym.length && <p className="small muted" style={{ margin: 0 }}>Toque em ☆ nas máquinas que sua academia tem. A IA vai usar essa lista ao montar suas fichas.</p>}
      <div className="machine-grid">
        {list.map((m) => (
          <div key={m.id} className="machine-card" onClick={() => setOpen(m)}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div className="machine-ico">{m.icon}</div>
              <div className="spacer" style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 650 }}>{m.name}</div>
                <div className="small muted">{m.category} · {LOAD_LABEL[m.load]}</div>
              </div>
              <button className={'star' + (gym.includes(m.id) ? ' on' : '')} aria-label={gym.includes(m.id) ? 'Remover da minha academia' : 'Minha academia tem'}
                onClick={(e) => { e.stopPropagation(); toggleGym(m.id) }}>{gym.includes(m.id) ? '★' : '☆'}</button>
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>
              {m.movements.length} movimento{m.movements.length > 1 ? 's' : ''}{customCount.get(m.id) ? ` · ${customCount.get(m.id)} seu${customCount.get(m.id) > 1 ? 's' : ''}` : ''}
            </div>
          </div>
        ))}
      </div>
      {open && <MachineDetail machine={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

/* ---------- Detalhe da máquina ---------- */

export function MachineDetail({ machine: m, onClose }: { machine: Machine; onClose: () => void }) {
  const all = useLiveQuery(() => db.exercises.toArray(), []) ?? []
  const byId = useMemo(() => new Map(all.map((e) => [e.id, e])), [all])
  const mine = all.filter((e) => e.machineId === m.id)
  const [form, setForm] = useState<{ movement?: MachineMovement; target?: Exercise } | null>(null)

  if (form) return <MachineExerciseForm machine={m} movement={form.movement} target={form.target} onClose={() => setForm(null)} />

  return (
    <Modal title={`${m.icon} ${m.name}`} onClose={onClose}>
      <div className="stack">
        <MachinePhoto id={m.id} />
        <div className="row wrap">
          <span className="tag">{m.category}</span>
          <span className="tag accent">{LOAD_LABEL[m.load]}</span>
          {m.aka && <span className="small muted">também: {m.aka.join(', ')}</span>}
        </div>
        {LOAD_HINT[m.load] && <div className="tip"><Ico n="scale" />{LOAD_HINT[m.load]}</div>}
        {m.tip && <div className="tip"><Ico n="tip" />{m.tip}</div>}
        {m.adjustments.length > 0 && <div className="small"><strong>Ajustes:</strong> <span className="muted">{m.adjustments.join(' · ')}</span></div>}

        {mine.length > 0 && (
          <>
            <div className="section-title" style={{ margin: '6px 0 0' }}>Seus exercícios nesta máquina</div>
            {mine.map((e) => (
              <div key={e.id} className="list-item pick" onClick={() => setForm({ target: e })}>
                <div className="spacer">
                  <div style={{ fontWeight: 600 }}>{e.name}</div>
                  <div className="small muted">{settingsText(e) || 'sem ajustes salvos'}</div>
                </div>
                <span className="tag accent">meu</span>
              </div>
            ))}
          </>
        )}

        <div className="section-title" style={{ margin: '6px 0 0' }}>Movimentos</div>
        {m.movements.map((mv) => {
          const ex = resolveMovement(mv, byId)
          return (
            <div key={mv.name} className="list-item">
              <div className="spacer">
                <div style={{ fontWeight: 600 }}>{mv.name}</div>
                <div className="small muted">{mv.muscle}{ex ? ` · na biblioteca${ex.tier ? ` (tier ${ex.tier})` : ''}` : ''}</div>
                {ex && settingsText(ex) && <div className="small" style={{ color: 'var(--ok)' }}><Ico n="settings" />{settingsText(ex)}</div>}
              </div>
              {ex
                ? <button className="btn sm" onClick={() => setForm({ movement: mv, target: ex })}><Ico n="settings" />Ajustes</button>
                : <button className="btn sm primary" onClick={() => setForm({ movement: mv })}><Icon.plus /> Criar</button>}
            </div>
          )
        })}
        <button className="btn block" onClick={() => setForm({})}><Icon.plus /> Outro exercício nesta máquina</button>
      </div>
    </Modal>
  )
}

/* ---------- Criar exercício por máquina / salvar ajustes ---------- */

export function MachineExerciseForm({ machine: m, movement, target, onClose }: {
  machine: Machine; movement?: MachineMovement; target?: Exercise; onClose: () => void
}) {
  const editingExisting = !!target
  const isCatalog = !!target && !target.custom
  const [name, setName] = useState(target?.name ?? (movement ? movement.name : ''))
  const [muscle, setMuscle] = useState<Muscle>(target?.muscle ?? movement?.muscle ?? (MUSCLES[0]))
  const [brand, setBrand] = useState(target?.brand ?? '')
  const [settings, setSettings] = useState<Record<string, string>>(target?.settings ?? {})
  const [notes, setNotes] = useState(target?.notes ?? '')
  const [extraKey, setExtraKey] = useState('')
  const keys = [...new Set([...m.adjustments, ...Object.keys(settings)])]

  const clean = () => Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))

  const save = async () => {
    const s = clean()
    if (isCatalog) {
      await db.exercises.update(target!.id, { settings: Object.keys(s).length ? s : undefined, brand: brand.trim() || undefined, notes: notes.trim() || undefined, updatedAt: Date.now() })
    } else {
      if (!name.trim()) return
      await db.exercises.put({
        ...(target ?? {}),
        id: target?.id ?? uid(), name: name.trim(), muscle, custom: true, updatedAt: Date.now(),
        equipment: equipmentOf(m), equipmentDetail: m.name + (brand.trim() ? ` (${brand.trim()})` : ''),
        machineId: m.id, brand: brand.trim() || undefined,
        settings: Object.keys(s).length ? s : undefined, notes: notes.trim() || undefined,
      } as Exercise)
    }
    onClose()
  }
  const remove = async () => {
    if (!target?.custom || !confirm(`Excluir "${target.name}"? Fichas que usam ele vão mostrar "exercício removido".`)) return
    await db.exercises.delete(target.id); onClose()
  }

  return (
    <Modal title={isCatalog ? `Ajustes · ${target!.name}` : editingExisting ? 'Editar exercício' : `Novo exercício · ${m.name}`} onClose={onClose}
      footer={<div className="row">
        {target?.custom && <button className="btn danger" onClick={remove}><Icon.trash /></button>}
        <button className="btn primary block" onClick={save} disabled={!isCatalog && !name.trim()}>Salvar</button>
      </div>}>
      <div className="stack">
        {!isCatalog && (
          <>
            <label className="field">Nome do exercício
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={`Ex.: ${m.movements[0]?.name ?? m.name}`} autoFocus={!movement} />
            </label>
            {!movement && !editingExisting && m.movements.length > 0 && (
              <div className="chips">
                {m.movements.map((mv) => <button key={mv.name} className="chip" onClick={() => { setName(mv.name); setMuscle(mv.muscle) }}>{mv.name}</button>)}
              </div>
            )}
            <label className="field">Grupo muscular
              <select className="input" value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle)}>
                {MUSCLES.map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
          </>
        )}
        <label className="field">Marca / modelo (opcional)
          <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Ex.: Hammer Strength, Matrix, a do canto…" />
        </label>

        <div className="section-title" style={{ margin: '4px 0 0' }}>Seus ajustes nesta máquina</div>
        <div className="grid-2">
          {keys.map((k) => (
            <label key={k} className="field">{k}
              <input className="input" value={settings[k] ?? ''} placeholder="—" onChange={(e) => setSettings({ ...settings, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        <div className="row">
          <input className="input spacer" placeholder="Outro ajuste (ex.: Pino do encosto)" value={extraKey} onChange={(e) => setExtraKey(e.target.value)} />
          <button className="btn" disabled={!extraKey.trim()} onClick={() => { setSettings({ ...settings, [extraKey.trim()]: settings[extraKey.trim()] ?? '' }); setExtraKey('') }}>Adicionar</button>
        </div>
        {LOAD_HINT[m.load] && <p className="small muted" style={{ margin: 0 }}><Ico n="scale" />{LOAD_HINT[m.load]}</p>}
        <label className="field">Observações
          <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: pegada neutra, descer até 90°…" />
        </label>
        <p className="small muted" style={{ margin: 0 }}>Os ajustes aparecem durante o treino, em "Como executar".</p>
      </div>
    </Modal>
  )
}

/* ---------- Máquinas da minha academia (Perfil) ---------- */

export function GymMachinesPicker({ onClose }: { onClose: () => void }) {
  const profile = useProfile()
  const [sel, setSel] = useState<string[] | null>(null)
  const cur = sel ?? profile?.gymMachines ?? []
  const toggle = (id: string) => setSel(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])
  return (
    <Modal title="Máquinas da minha academia" onClose={onClose}
      footer={<button className="btn primary block" onClick={async () => { await saveProfile({ gymMachines: cur }); onClose() }}>Salvar ({cur.length})</button>}>
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>Marque o que existe onde você treina. A IA só vai sugerir exercícios de máquina que você tem.</p>
        {MACHINE_CATEGORIES.map((c) => (
          <div key={c}>
            <div className="section-title" style={{ margin: '8px 0 6px' }}>{c}</div>
            <div className="row wrap">
              {MACHINES.filter((m) => m.category === c).map((m) => (
                <button key={m.id} className={'chip' + (cur.includes(m.id) ? ' on' : '')} onClick={() => toggle(m.id)}>{m.icon} {m.name}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}
