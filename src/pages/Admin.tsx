import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminStats, usePremium, type AdminStats, type Conta } from '../cloud/premium'
import { AdminPanel } from '../components/AdminPanel'
import { Ico, Icon } from '../ui'

const n = (v: number) => v.toLocaleString('pt-BR')
const quando = (t: number) => {
  if (!t) return '—'
  const d = (Date.now() - t) / 86400000
  return d < 1 / 24 ? 'agora' : d < 1 ? `há ${Math.round(d * 24)} h` : d < 30 ? `há ${Math.round(d)} d` : new Date(t).toLocaleDateString('pt-BR')
}
const PROV: Record<string, string> = { 'google.com': 'Google', password: 'E-mail', 'apple.com': 'Apple' }

function Kpi({ label, v, sub }: { label: string; v: number | string; sub?: string }) {
  return <div className="kpi"><div className="small muted">{label}</div><div className="kpi-v">{v}</div>{sub && <div className="small muted">{sub}</div>}</div>
}
function Dist({ title, data }: { title: string; data: Conta }) {
  const tot = data.reduce((a, [, c]) => a + c, 0) || 1
  return (
    <div className="card">
      <strong>{title}</strong>
      <div className="stack" style={{ gap: 6, marginTop: 8 }}>
        {data.length === 0 && <div className="small muted">Sem dados</div>}
        {data.map(([k, c]) => (
          <div key={k}>
            <div className="row small"><span className="spacer">{PROV[k] ?? k}</span><strong>{c}</strong><span className="muted" style={{ width: 42, textAlign: 'right' }}>{Math.round((c / tot) * 100)}%</span></div>
            <div className="progress-bar" style={{ height: 6 }}><div style={{ width: `${(c / tot) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Admin() {
  const nav = useNavigate()
  const prem = usePremium()
  const [tab, setTab] = useState<'geral' | 'premium'>('geral')
  const [st, setSt] = useState<AdminStats | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = () => { setErr(null); adminStats().then(setSt).catch((e) => setErr(e.message)) }
  useEffect(() => { if (prem?.admin) load() }, [prem?.admin])

  if (!prem?.admin) return <div className="card">Somente o admin.</div>
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row">
        <button className="btn ghost sm" onClick={() => nav(-1)}><Icon.back /> Voltar</button>
        <div className="spacer" />
        {tab === 'geral' && <button className="btn ghost sm" onClick={load}>↻ Atualizar</button>}
      </div>
      <h1 style={{ margin: 0 }}><Ico n="admin" />Admin</h1>
      <div className="row" style={{ gap: 6 }}>
        <button className={'chip' + (tab === 'geral' ? ' on' : '')} onClick={() => setTab('geral')}><Ico n="stats" />Visão geral</button>
        <button className={'chip' + (tab === 'premium' ? ' on' : '')} onClick={() => setTab('premium')}><Ico n="crown" />Premium</button>
      </div>

      {tab === 'premium' ? <div className="card"><AdminPanel /></div> : (
        <>
          {err && <div className="card" style={{ color: 'var(--danger)' }}>{err}</div>}
          {!st && !err && <div className="small muted">Carregando…</div>}
          {st && (
            <>
              <div className="kpi-grid">
                <Kpi label="Cadastrados" v={n(st.cadastrados)} sub={`+${st.novos.d7} na semana · +${st.novos.d1} hoje`} />
                <Kpi label="Ativos hoje" v={n(st.acessaram.d1)} sub={`${st.treinaram.d1} treinaram`} />
                <Kpi label="Ativos 7 dias" v={n(st.acessaram.d7)} sub={`${st.treinaram.d7} treinaram`} />
                <Kpi label="Ativos 30 dias" v={n(st.acessaram.d30)} sub={`${st.treinaram.d30} treinaram`} />
                <Kpi label="Treinos 7 dias" v={n(st.treinos.d7)} sub={`${n(st.treinos.d30)} em 30 dias`} />
                <Kpi label="Treinos no total" v={n(st.treinos.total)} sub={`${st.treinos.forge30} FORGE em 30 d`} />
                <Kpi label="Fichas IA 30 dias" v={n(st.ia30)} />
                <Kpi label="No ranking" v={n(st.ranking)} sub={`${st.cortesias} Premium cortesia`} />
              </div>
              <div className="small muted">"Ativos" = abriram o app logados no período. "Treinaram" = concluíram pelo menos 1 treino. Quem usa sem conta não aparece aqui.</div>

              <div className="card">
                <strong>Últimos cadastros</strong>
                <div className="list" style={{ marginTop: 8 }}>
                  {st.ultimos.map((u) => (
                    <div key={u.uid} className="list-item">
                      <div className="spacer" style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.nome || u.email || 'Sem nome'}</div>
                        <div className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.email} · {PROV[u.provedor] ?? u.provedor}{u.objetivo ? ` · ${u.objetivo}` : ''}</div>
                      </div>
                      <div className="small" style={{ textAlign: 'right' }}>
                        <div>{u.treinos} treino{u.treinos === 1 ? '' : 's'}</div>
                        <div className="muted">entrou {quando(u.criado)} · visto {quando(u.ultimoAcesso)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <Dist title="Objetivo" data={st.objetivos} />
              <Dist title="Nível" data={st.nivel} />
              <Dist title="Idade" data={st.idade} />
              <Dist title="Sexo" data={st.sexo} />
              <Dist title="Onde treina" data={st.local} />
              <Dist title="Dias por semana" data={st.diasSemana} />
              <Dist title="Login" data={st.provedores} />
              <div className="small muted">Atualizado {quando(st.geradoEm)}.</div>
            </>
          )}
        </>
      )}
    </div>
  )
}
