import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { saveProfile } from '../db'
import { useGame, useProfile } from '../hooks'
import { useCloud } from '../components/account'
import { fetchRanking, leaveRanking, pushRanking, type RankResp, type RankTipo } from '../cloud/ranking'
import { Ico, Icon, initials } from '../ui'

const TABS: { id: RankTipo; label: string }[] = [
  { id: 'total', label: 'Nível total' }, { id: 'for', label: 'FOR' }, { id: 'vig', label: 'VIG' }, { id: 'semana', label: 'Semana' },
]
const MEDAL = ['🥇', '🥈', '🥉']

export default function Ranking() {
  const nav = useNavigate()
  const cloud = useCloud()
  const profile = useProfile()
  const game = useGame()
  const [tipo, setTipo] = useState<RankTipo>('total')
  const [data, setData] = useState<RankResp | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [nome, setNome] = useState('')
  const on = !!profile?.rankingOn
  const signed = !!cloud.user

  useEffect(() => { setNome(profile?.rankingName ?? (profile?.name ?? '').split(' ')[0] ?? '') }, [profile?.rankingName, profile?.name])

  useEffect(() => {
    if (!signed) return
    let alive = true
    setErr(null); setData(null)
    fetchRanking(tipo).then((d) => alive && setData(d)).catch((e) => alive && setErr(e.message))
    return () => { alive = false }
  }, [tipo, signed, on])

  const join = async () => {
    if (!game || nome.trim().length < 2) return
    setBusy(true); setErr(null)
    try { await pushRanking(nome.trim(), game, true); await saveProfile({ rankingOn: true, rankingName: nome.trim() }) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const leave = async () => {
    if (!confirm('Sair do ranking? Seu apelido e níveis deixam de aparecer para os outros.')) return
    setBusy(true)
    try { await leaveRanking(); localStorage.removeItem('forge-rank-sent'); await saveProfile({ rankingOn: false }) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  const val = (x: RankResp['lista'][number]) =>
    tipo === 'total' ? <><strong>{x.total}</strong> <span className="small muted">FOR {x.forLv} · VIG {x.vigLv}</span></>
      : tipo === 'for' ? <><strong>Nv {x.forLv}</strong> <span className="small muted">{x.forXp.toLocaleString('pt-BR')} XP</span></>
        : tipo === 'vig' ? <><strong>Nv {x.vigLv}</strong> <span className="small muted">{x.vigXp.toLocaleString('pt-BR')} XP</span></>
          : <><strong>{x.semanaXp.toLocaleString('pt-BR')}</strong> <span className="small muted">XP</span></>

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row"><button className="btn ghost sm" onClick={() => nav(-1)}><Icon.back /> Voltar</button></div>
      <h1 style={{ margin: 0 }}><Ico n="trophy" />Ranking</h1>

      {!signed ? (
        <div className="card">Entre na sua conta (Perfil) para ver e participar do ranking.</div>
      ) : !on && (
        <div className="card stack" style={{ gap: 10 }}>
          <strong>Participe do ranking</strong>
          <div className="small muted">Aparecem só o apelido que você escolher, seus níveis e XP. Nada de foto, e-mail ou dados de saúde. Você pode sair quando quiser.</div>
          <input className="input" value={nome} maxLength={20} placeholder="Seu apelido" onChange={(e) => setNome(e.target.value)} />
          <button className="btn primary" disabled={busy || nome.trim().length < 2 || !game} onClick={join}>{busy ? '…' : 'Entrar no ranking'}</button>
        </div>
      )}

      {signed && (
        <>
          <div className="row wrap" style={{ gap: 6 }}>
            {TABS.map((t) => <button key={t.id} className={'chip' + (t.id === tipo ? ' on' : '')} onClick={() => setTipo(t.id)}>{t.label}</button>)}
          </div>
          {tipo === 'semana' && <div className="small muted">XP de musculação + cardio desde segunda. Zera toda semana.</div>}
          {err && <div className="card" style={{ borderColor: 'var(--danger, #e5484d)' }}>{err}</div>}
          {!data && !err && <div className="small muted">Carregando…</div>}
          {data && (
            <>
              {data.eu && (
                <div className="card row" style={{ borderColor: 'var(--accent)' }}>
                  <div className="spacer"><div className="small muted">Sua posição</div><div style={{ fontWeight: 900, fontSize: '1.4rem' }}>{data.eu.posicao ? `#${data.eu.posicao}` : '—'}</div></div>
                  <div style={{ textAlign: 'right' }}>{val(data.eu)}</div>
                </div>
              )}
              <div className="list">
                {data.lista.length === 0 && <div className="small muted">Ninguém por aqui ainda{tipo === 'semana' ? ' nesta semana' : ''}.</div>}
                {data.lista.map((x, i) => (
                  <div key={i} className="list-item" style={x.eu ? { borderColor: 'var(--accent)' } : undefined}>
                    <span style={{ width: 30, textAlign: 'center', fontWeight: 800 }}>{MEDAL[i] ?? i + 1}</span>
                    <span className="avatar-sm">{initials(x.nome)}</span>
                    <div className="spacer" style={{ minWidth: 0, fontWeight: 700 }}>{x.nome}{x.premium && <span className="tag accent" style={{ marginLeft: 6, fontSize: '.65rem' }}>PREMIUM</span>}{x.eu ? ' (você)' : ''}</div>
                    <div style={{ textAlign: 'right' }}>{val(x)}</div>
                  </div>
                ))}
              </div>
              <div className="small muted">{data.participantes} participante{data.participantes === 1 ? '' : 's'}</div>
            </>
          )}
          {on && <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={leave}>Sair do ranking ({profile?.rankingName})</button>}
        </>
      )}
    </div>
  )
}
