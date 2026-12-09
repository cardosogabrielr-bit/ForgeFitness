// Atualização automática do app instalado (PWA): procura versão nova ao abrir, ao voltar para o app
// e a cada 30 min. Quando o novo service worker assume, a página recarrega sozinha (registerType autoUpdate).
import { registerSW } from 'virtual:pwa-register'
import { Capacitor } from '@capacitor/core'

// No app Android (Capacitor) os arquivos já vêm no APK: sem service worker
if ('serviceWorker' in navigator && !Capacitor.isNativePlatform()) {
  // quando a versão nova assume o controle, recarrega uma vez para usá-la
  let recarregou = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recarregou || !hadController) return
    recarregou = true
    location.reload()
  })
  const hadController = !!navigator.serviceWorker.controller

  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return
      // se houver versão esperando (de um app antigo), manda assumir
      const ativar = () => reg.waiting?.postMessage({ type: 'SKIP_WAITING' })
      ativar()
      reg.addEventListener('updatefound', () => {
        reg.installing?.addEventListener('statechange', (e) => { if ((e.target as ServiceWorker).state === 'installed') ativar() })
      })
      const check = () => { if (navigator.onLine) reg.update().then(ativar).catch(() => undefined) }
      check()
      setInterval(check, 30 * 60 * 1000)
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
    },
  })
}

// Identificação da versão (aparece no Perfil e ajuda a confirmar atualizações)
export const BUILD_ID: string = import.meta.env.VITE_BUILD_ID || 'dev'
;(window as unknown as { __forgeBuild?: string }).__forgeBuild = BUILD_ID
