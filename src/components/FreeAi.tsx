import { useCallback, useEffect, useState } from 'react'
import { freeStatus, type FreeStatus } from '../ai'
import { rewardedAvailable, showRewarded } from '../ads'
import { useCloud } from './account'

const dias = (ms: number) => Math.max(1, Math.ceil((ms - Date.now()) / 86400000))

/** Plano grátis: assistir vídeos premiados libera a ficha com IA. */
export function FreeAiCard({ onStatus }: { onStatus: (s: FreeStatus | null) => void }) {
  const cloud = useCloud()
  const [st, setSt] = useState<FreeStatus | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const uid = cloud.user?.uid

  const refresh = useCallback(async () => {
    try { const s = await freeStatus(); setSt(s); onStatus(s); return s } catch (e) { setError((e as Error).message); onStatus(null); return null }
  }, [onStatus])
  useEffect(() => { if (uid) refresh() }, [uid, refresh])

  if (!uid) return (
    <div className="card stack">
      <h3>🎬 IA grátis</h3>
      <p className="small muted" style={{ margin: 0 }}>Entre na sua conta (Perfil → Conta) para montar fichas com IA.</p>
    </div>
  )

  const watch = async () => {
    if (!st) return
    setError(''); setBusy('Carregando vídeo…')
    try {
      const ok = await showRewarded(uid)
      if (!ok) { setError('O vídeo foi fechado antes do fim, então não contou.'); return }
      setBusy('Confirmando com o Google…')
      // a confirmação chega ao servidor em alguns segundos
      const before = st.videos
      for (let i = 0; i < 8; i++) {
        await new Promise((r) => setTimeout(r, 1500))
        const s = await refresh()
        if (s && (s.videos > before || s.fichas !== st.fichas)) return
      }
      setError('O vídeo ainda não foi confirmado. Ele deve aparecer em instantes; toque em atualizar.')
    } catch (e) { setError((e as Error).message || 'Nenhum vídeo disponível agora. Tente de novo em instantes.') }
    finally { setBusy(null) }
  }

  // Conta liberada no servidor: sem vídeos
  if (st?.admin) return null
  // Fora do app Android não há vídeos premiados
  if (st && !rewardedAvailable) return (
    <div className="card stack">
      <h3>🎬 IA grátis</h3>
      <p className="small muted" style={{ margin: 0 }}>A ficha com IA grátis é liberada assistindo a vídeos no app FORGE para Android.</p>
    </div>
  )

  const pct = st ? Math.min(100, (st.videos / st.custo) * 100) : 0
  return (
    <div className="card stack" style={{ borderColor: 'var(--accent)' }}>
      <div className="row">
        <h3 style={{ margin: 0 }}>🎬 IA grátis</h3>
        <div className="spacer" />
        <button className="btn ghost sm" onClick={refresh} disabled={!!busy}>Atualizar</button>
      </div>
      {!st ? <p className="small muted" style={{ margin: 0 }}>Carregando…</p> : st.limite ? (
        <p className="small" style={{ margin: 0 }}>Você já usou as fichas deste ciclo. Novo ciclo em {st.terminaEm ? dias(st.terminaEm) : 15} dia(s).</p>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            {st.fichas === 0
              ? `Assista ${st.custo} vídeos para liberar 1 ficha com IA a cada 15 dias. Pode assistir aos poucos — o progresso fica salvo.`
              : `Quer outra versão? Mais ${st.custo} vídeos.`}
            {st.terminaEm ? ` Ciclo termina em ${dias(st.terminaEm)} dia(s).` : ''}
          </p>
          <div className="progress-bar"><div style={{ width: `${pct}%` }} /></div>
          <div className="row small">
            <strong>{Math.min(st.videos, st.custo)}/{st.custo} vídeos</strong>
            <div className="spacer" />
            {st.podeGerar && <span className="tag accent">✅ Ficha liberada</span>}
          </div>
          {!st.podeGerar && (
            <button className="btn primary block" style={{ minHeight: 48 }} disabled={!!busy} onClick={watch}>
              {busy ?? `▶ Assistir vídeo (${st.videos + 1}/${st.custo})`}
            </button>
          )}
        </>
      )}
      {error && <div className="tip" style={{ background: 'rgba(255,92,108,.14)', color: 'var(--danger)' }}>{error}</div>}
    </div>
  )
}
