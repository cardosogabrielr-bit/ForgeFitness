import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { syncCatalog } from './db'
import './pwa-update'

syncCatalog().catch((e) => console.error('Falha ao sincronizar catálogo', e))
// chaves de IA próprias não são mais usadas: apaga a que estiver guardada no aparelho
import('./db').then(({ db }) => db.meta.delete('ai')).catch(() => undefined)
import('./cloud/analytics').then((m) => m.initAnalytics()).catch(() => undefined)
import('./cloud/sync').then((m) => m.initCloud()).catch((e) => console.error('Falha ao iniciar a nuvem', e))

// volta do Mercado Pago: /?premium=retorno → tela do Premium
if (new URLSearchParams(location.search).get('premium') === 'retorno') history.replaceState(null, '', location.pathname + '#/premium?retorno=1')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
