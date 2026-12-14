import { useCallback, useEffect, useState } from 'react'
import { Ico } from '../ui'
import { useNavigate } from 'react-router-dom'
import { PREMIUM_SALES } from '../cloud/premium'
import { freeStatus, type FreeStatus } from '../ai'
import { rewardedAvailable, showRewarded } from '../ads'
import { useCloud } from './account'

const dias = (ms: number) => Math.max(1, Math.ceil((ms - Date.now()) / 86400000))
/** Cadência sugerida: espalhar os vídeos pelo ciclo (ex.: 5 em 15 dias → 1 a cada 3 dias) */
const cadencia = (st: FreeStatus) => Math.max(1, Math.floor(15 / Math.max(1, st.custo)))

/** Estado do plano grátis + assistir vídeo (compartilhado entre a tela da IA e o convite na Home) */
export function useFreeAi(onStatus?: (s: FreeStatus | null) => void) {
  const cloud = useCloud()
  const uid = cloud.user?.uid
  const [st, setSt] = useState<FreeStatus | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try { const s = await freeStatus(); setSt(s); onStatus?.(s); return s } catch (e) { setError((e as Error).message); onStatus?.(null); return null }
  }, [onStatus])
  useEffect(() => { if (uid) refresh() }, [uid, refresh])

  const watch = async () => {
    if (!st || !uid) return
    setError(''); setBusy('Carregando vídeo…')
    try {
      const ok = await showRewarded(uid)
      if (!ok) { setError('O vídeo foi fechado antes do fim, então não contou.'); return }
      setBusy('Confirmando com o Google…')
      const before = st.videos
      for (let i = 0; i < 8; i++) {
        await new Promise((r) => setTimeout(r, 1500))
        const s = await refresh()
        if (s && (s.videos > before || s.fichas !== st.fichas)) { localStorage.setItem('forge-last-video', String(Date.now())); return }
      }
      setError('O vídeo ainda não foi confirmado. Ele deve aparecer em instantes; toque em atualizar.')
    } catch (e) { setError((e as Error).message || 'Nenhum vídeo disponível agora. Tente de novo em instantes.') }
    finally { setBusy(null) }
  }
  return { uid, st, busy, error, refresh, watch }
}

/** Cartão na tela "Montar com IA" */
export function FreeAiCard({ onStatus }: { onStatus: (s: FreeStatus | null) => void }) {
  const nav = useNavigate()
  const { uid, st, busy, error, refresh, watch } = useFreeAi(onStatus)

  if (!uid) return (
    <div className="card stack">
      <h3><Ico n="ai" />IA do FORGE</h3>
      <p className="small muted" style={{ margin: 0 }}>Entre na sua conta (Perfil) para montar fichas com IA. <strong>A primeira é grátis.</strong></p>
    </div>
  )
  if (st?.admin) return null
  if (st?.premium) return (
    <div className="card stack" style={{ borderColor: 'var(--accent)' }}>
      <h3 style={{ margin: 0 }}><Ico n="crown" />Premium: IA sem vídeos</h3>
      <p className="small muted" style={{ margin: 0 }}>{st.limite ? 'Você usou as 10 fichas com IA dos últimos 30 dias.' : `Restam ${st.premiumRestantes ?? 0} ficha(s) com IA nos próximos 30 dias.`}</p>
    </div>
  )
  if (st?.gratis) return (
    <div className="card stack" style={{ borderColor: 'var(--ok)' }}>
      <h3 style={{ margin: 0 }}><Ico n="gift" />Sua primeira ficha com IA é grátis</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Monte agora, sem vídeos. Depois, a <strong>próxima ficha</strong> é liberada com <strong>5 vídeos curtos em até 15 dias</strong>
        {rewardedAvailable ? ' — 1 a cada 3 dias, no seu ritmo.' : ' no app Android.'}
      </p>
    </div>
  )
  if (st && !rewardedAvailable) return (
    <div className="card stack">
      <h3><Ico n="video" />Próxima ficha</h3>
      <p className="small muted" style={{ margin: 0 }}>A próxima ficha com IA é liberada assistindo a vídeos no app FORGE para Android.</p>
      {PREMIUM_SALES && <button className="btn primary" onClick={() => nav('/premium')}><Ico n="crown" />Conhecer o Premium</button>}
    </div>
  )

  const pct = st ? Math.min(100, (st.videos / Math.max(1, st.custo)) * 100) : 0
  return (
    <div className="card stack" style={{ borderColor: 'var(--accent)' }}>
      <div className="row">
        <h3 style={{ margin: 0 }}><Ico n="video" />Próxima ficha com IA</h3>
        <div className="spacer" />
        <button className="btn ghost sm" onClick={refresh} disabled={!!busy}>Atualizar</button>
      </div>
      {!st ? <p className="small muted" style={{ margin: 0 }}>Carregando…</p> : st.limite ? (
        <p className="small" style={{ margin: 0 }}>Você já usou as fichas deste ciclo. Novo ciclo em {st.terminaEm ? dias(st.terminaEm) : 15} dia(s).</p>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            {st.fichas === 0
              ? `Assista ${st.custo} vídeos até o fim do ciclo de 15 dias — sugestão: 1 a cada ${cadencia(st)} dias. O progresso fica salvo.`
              : `Quer outra versão? Mais ${st.custo} vídeos.`}
            {st.terminaEm ? ` Faltam ${dias(st.terminaEm)} dia(s) no ciclo.` : ''}
          </p>
          <div className="progress-bar"><div style={{ width: `${pct}%` }} /></div>
          <div className="row small">
            <strong>{Math.min(st.videos, st.custo)}/{st.custo} vídeos</strong>
            <div className="spacer" />
            {st.podeGerar && <span className="tag accent"><Ico n="check" />Ficha liberada</span>}
          </div>
          {!st.podeGerar && (
            <button className="btn primary block" style={{ minHeight: 48 }} disabled={!!busy} onClick={watch}>
              {busy ?? `▶ Assistir vídeo ${st.videos + 1} de ${st.custo}`}
            </button>
          )}
        </>
      )}
      {error && <div className="tip" style={{ background: 'rgba(255,92,108,.14)', color: 'var(--danger)' }}>{error}</div>}
    </div>
  )
}

/** Convite na tela inicial (Android): cadência de 1 vídeo a cada poucos dias até liberar a próxima ficha */
export function FreeAiInvite() {
  const nav = useNavigate()
  const { uid, st, busy, error, watch } = useFreeAi()
  if (!rewardedAvailable || !uid || !st || st.admin || st.premium || st.limite) return null
  if (st.gratis) return (
    <button className="card invite" onClick={() => nav('/fichas/ia')}>
      <Ico n="gift" />
      <div className="spacer" style={{ textAlign: 'left' }}>
        <div style={{ fontWeight: 800 }}>Sua primeira ficha com IA é grátis</div>
        <div className="small muted">Toque para montar agora</div>
      </div>
    </button>
  )
  if (st.podeGerar) return (
    <button className="card invite" onClick={() => nav('/fichas/ia')}>
      <Ico n="check" />
      <div className="spacer" style={{ textAlign: 'left' }}>
        <div style={{ fontWeight: 800 }}>Sua próxima ficha com IA está liberada</div>
        <div className="small muted">Toque para montar</div>
      </div>
    </button>
  )
  // cadência sugerida: destaca quando chegou a hora do próximo vídeo
  const last = Number(localStorage.getItem('forge-last-video') || 0)
  const due = Date.now() - last >= cadencia(st) * 86400000 * 0.9 || st.videos === 0
  return (
    <div className="card invite">
      <Ico n="video" />
      <div className="spacer" style={{ textAlign: 'left' }}>
        <div style={{ fontWeight: 800 }}>Você viu {st.videos} de {st.custo} vídeos para refazer seu treino</div>
        <div className="progress-bar" style={{ margin: '6px 0' }}><div style={{ width: `${(st.videos / Math.max(1, st.custo)) * 100}%` }} /></div>
        <div className="small muted">
          {due ? (st.videos === 0 ? 'Comece hoje: 1 vídeo curto' : 'Hora do vídeo de hoje') : `Próximo vídeo sugerido em ${cadencia(st)} dia(s)`}{st.terminaEm ? ` · ${dias(st.terminaEm)} dia(s) no ciclo` : ''}
        </div>
        {error && <div className="small" style={{ color: 'var(--danger)' }}>{error}</div>}
      </div>
      <button className={'btn sm' + (due ? ' primary' : '')} disabled={!!busy} onClick={watch}>{busy ? '…' : '▶ Assistir'}</button>
    </div>
  )
}
