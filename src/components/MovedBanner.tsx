import { useState } from 'react'
import { APP_URL, HOSTED } from '../cloud/config'

/** Aviso no endereço antigo (GitHub Pages): o FORGE agora mora no Firebase Hosting */
export function MovedBanner() {
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('forge-moved-ok') === '1' } catch { return false } })
  if (HOSTED || hidden || !location.hostname.endsWith('github.io')) return null
  return (
    <div className="moved">
      <div>
        <strong>O FORGE mudou de endereço</strong>
        <p className="small" style={{ margin: '4px 0 0' }}>
          Use <a href={APP_URL}>forge-fitness-cdd01.web.app</a> (lá o login com Google funciona no iPhone).
          Para levar seus dados: entre com e-mail aqui antes, ou use Perfil → Exportar e importe no novo endereço.
        </p>
      </div>
      <div className="row">
        <button className="btn sm ghost" onClick={() => { try { sessionStorage.setItem('forge-moved-ok', '1') } catch { /* */ } setHidden(true) }}>Agora não</button>
        <a className="btn sm primary" href={APP_URL}>Abrir novo</a>
      </div>
    </div>
  )
}
