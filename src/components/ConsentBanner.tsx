import { useSyncExternalStore } from 'react'
import { Ico } from '../ui'
import { analyticsAvailable, consentStore, setConsent } from '../cloud/analytics'

export function useConsent() { return useSyncExternalStore(consentStore.subscribe, consentStore.get) }

/** Aviso de estatísticas de uso (LGPD): só aparece enquanto a pessoa não escolher */
export function ConsentBanner() {
  const consent = useConsent()
  if (!analyticsAvailable || consent !== null) return null
  return (
    <div className="consent" role="dialog" aria-label="Estatísticas de uso">
      <div>
        <strong><Ico n="stats" />Podemos medir o uso do app?</strong>
        <p className="small muted" style={{ margin: '4px 0 0' }}>
          O FORGE usa estatísticas anônimas (Google Analytics) para saber quais telas são usadas e melhorar o app.
          Seus treinos, medidas e dados de saúde não são enviados. Dá para mudar depois no Perfil.
        </p>
      </div>
      <div className="row">
        <button className="btn sm ghost" onClick={() => setConsent('denied')}>Recusar</button>
        <button className="btn sm primary" onClick={() => setConsent('granted')}>Aceitar</button>
      </div>
    </div>
  )
}
