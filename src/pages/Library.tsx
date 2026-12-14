import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, EQUIPMENTS, MUSCLES, uid, type Exercise, type Muscle } from '../db'
import { Ico, ExerciseInfo, filterExercises, Icon, initials, Modal, MuscleChips, TierBadge } from '../ui'
import { MachineBrowser, MachineExerciseForm, machineOfExercise } from '../components/machines'
import { machineById } from '../data/maquinas'

export default function Library() {
  const all = useLiveQuery(() => db.exercises.toArray(), []) ?? []
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const [best, setBest] = useState(false)
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null)
  const [tab, setTab] = useState<'exercicios' | 'maquinas'>('exercicios')
  const list = filterExercises(all, q, muscle).filter((e) => !best || ['S+', 'S', 'A'].includes(e.tier ?? ''))
  const visible = all.filter((e) => !e.hidden).length

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="tab-title">Exercícios</h1>
          <div className="sub">{visible} na biblioteca</div>
        </div>
        {tab === 'exercicios' && <button className="btn primary" onClick={() => setEditing('new')}><Icon.plus /> Novo</button>}
      </div>

      <div className="seg" style={{ marginBottom: 14 }}>
        <button className={tab === 'exercicios' ? 'on' : ''} onClick={() => setTab('exercicios')}>Exercícios</button>
        <button className={tab === 'maquinas' ? 'on' : ''} onClick={() => setTab('maquinas')}>Máquinas</button>
      </div>

      {tab === 'maquinas' ? <MachineBrowser /> : (
      <div className="stack">
        <input className="input" placeholder="Buscar exercício…" value={q} onChange={(e) => setQ(e.target.value)} />
        <MuscleChips value={muscle} onChange={setMuscle} />
        <div className="row">
          <button className={'chip' + (best ? ' on' : '')} onClick={() => setBest(!best)}>★ Só os melhores (S+ a A)</button>
          <span className="small muted">{list.length} exercícios</span>
        </div>
        <div className="card" style={{ padding: '4px 14px' }}>
          <div className="list">
            {list.map((e) => (
              <div key={e.id} className="list-item pick" onClick={() => setEditing(e)}>
                <div className="avatar">{initials(e.name)}</div>
                <div className="spacer">
                  <div style={{ fontWeight: 600 }}>{e.name}</div>
                  <div className="small muted">{e.focus ?? e.muscle} · {e.equipment}</div>
                </div>
                {e.settings && <span title="Ajustes salvos"><Ico n="settings" /></span>}
                {e.custom && <span className="tag accent">meu</span>}
                <TierBadge tier={e.tier} />
              </div>
            ))}
            {!list.length && <p className="muted">Nada encontrado.</p>}
          </div>
        </div>
      </div>

      )}

      {editing && (editing !== 'new' && editing.custom && editing.machineId && machineById.get(editing.machineId)
        ? <MachineExerciseForm machine={machineById.get(editing.machineId)!} target={editing} onClose={() => setEditing(null)} />
        : <ExerciseForm ex={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onMachines={() => { setEditing(null); setTab('maquinas') }} />)}
    </>
  )
}

function ExerciseForm({ ex, onClose, onMachines }: { ex: Exercise | null; onClose: () => void; onMachines: () => void }) {
  const [name, setName] = useState(ex?.name ?? '')
  const [muscle, setMuscle] = useState<Muscle>(ex?.muscle ?? 'Peito')
  const [equipment, setEquipment] = useState(ex?.equipment ?? 'Halteres')
  const [notes, setNotes] = useState(ex?.notes ?? '')

  const save = async () => {
    if (!name.trim()) return
    await db.exercises.put({
      id: ex?.id ?? uid(), name: name.trim(), muscle, equipment, notes: notes.trim() || undefined,
      custom: ex?.custom ?? true, updatedAt: Date.now(),
    })
    onClose()
  }
  const remove = async () => {
    if (!ex || !confirm(`Excluir "${ex.name}"? Fichas que usam ele vão mostrar "exercício removido".`)) return
    await db.exercises.delete(ex.id)
    onClose()
  }

  const [adjusting, setAdjusting] = useState(false)
  const machine = ex ? machineOfExercise(ex) : undefined
  if (adjusting && machine && ex) return <MachineExerciseForm machine={machine} target={ex} onClose={onClose} />
  const adjustBtn = machine && ex && (
    <button className="btn block" onClick={() => setAdjusting(true)}>
      <Ico n="settings" />{ex.settings ? 'Editar' : 'Salvar'} meus ajustes no(a) {machine.name}
    </button>
  )

  if (ex?.catalog) {
    return (
      <Modal title={ex.name} onClose={onClose}
        footer={<button className="btn primary block" onClick={async () => { await db.exercises.update(ex.id, { notes: notes.trim() || undefined, updatedAt: Date.now() }); onClose() }}>Salvar anotação</button>}>
        <div className="stack">
          <div className="small muted">{ex.muscle} · {ex.equipment}</div>
          <ExerciseInfo ex={ex} />
          {adjustBtn}
          <label className="field">Minhas anotações
            <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: máquina 3 da academia, banco no furo 4…" />
          </label>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      title={ex ? 'Editar exercício' : 'Novo exercício'}
      onClose={onClose}
      footer={
        <div className="row">
          {ex?.custom && <button className="btn danger" onClick={remove}><Icon.trash /></button>}
          <button className="btn primary block" onClick={save} disabled={!name.trim()}>Salvar</button>
        </div>
      }
    >
      <div className="stack">
        {!ex && (
          <button className="tip" style={{ border: 0, textAlign: 'left', cursor: 'pointer', color: 'var(--text)' }} onClick={onMachines}>
            <Ico n="gym" /><strong>É numa máquina?</strong> Configure pela aba Máquinas: o grupo muscular vem preenchido e você salva os ajustes (banco, rolo, polia…).
          </button>
        )}
        {adjustBtn}
        <label className="field">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!ex} /></label>
        <div className="grid-2">
          <label className="field">Grupo muscular
            <select className="input" value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle)}>
              {MUSCLES.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label className="field">Equipamento
            <select className="input" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
              {EQUIPMENTS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
        </div>
        <label className="field">Observações / execução
          <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: pegada pronada, banco a 30°…" />
        </label>
      </div>
    </Modal>
  )
}
