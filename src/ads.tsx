import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'

/*
 * Banner de anúncio fixo abaixo da barra de abas.
 * - Android (app nativo): AdMob via @capacitor-community/admob
 * - Web/PWA (iPhone e PC): Google AdSense
 * Sem IDs configurados, nenhum espaço é reservado e nada é carregado.
 *
 * IDs (arquivo .env ou secrets do GitHub Actions):
 *   VITE_ADMOB_BANNER_ANDROID = ca-app-pub-XXXXXXXX/YYYYYYYY
 *   VITE_ADSENSE_CLIENT       = ca-pub-XXXXXXXXXXXXXXXX
 *   VITE_ADSENSE_SLOT         = 1234567890
 * Modo de teste: abra o app com ?ads=teste (desliga com ?ads=off).
 */

const ADMOB_TEST_BANNER = 'ca-app-pub-3940256099942544/6300978111' // ID oficial de teste do Google
const env = import.meta.env
const isNative = Capacitor.isNativePlatform()

function testMode(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('ads')
    if (q === 'teste') localStorage.setItem('forge-ads-test', '1')
    if (q === 'off') localStorage.removeItem('forge-ads-test')
    return localStorage.getItem('forge-ads-test') === '1'
  } catch { return false }
}

export const ADS = {
  test: testMode(),
  admobId: env.VITE_ADMOB_BANNER_ANDROID as string | undefined,
  adsenseClient: env.VITE_ADSENSE_CLIENT as string | undefined,
  adsenseSlot: env.VITE_ADSENSE_SLOT as string | undefined,
}

export const adsEnabled = isNative ? !!(ADS.admobId || ADS.test) : !!((ADS.adsenseClient && ADS.adsenseSlot) || ADS.test)

const setAdHeight = (px: number, withSafeArea = false) => {
  const root = document.documentElement
  root.style.setProperty('--ad-h', px && withSafeArea ? `calc(${px}px + env(safe-area-inset-bottom, 0px))` : `${px}px`)
  root.classList.toggle('has-ad', px > 0)
}

/* ---------- Android: AdMob ---------- */
let admobReady: Promise<void> | null = null
async function initAdMob() {
  const { AdMob, AdmobConsentStatus } = await import('@capacitor-community/admob')
  await AdMob.initialize({ initializeForTesting: ADS.test })
  // Consentimento (UMP): exigido na Europa; no resto do mundo normalmente não aparece
  try {
    const info = await AdMob.requestConsentInfo()
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) await AdMob.showConsentForm()
  } catch { /* segue sem formulário */ }
}

async function showNative(visible: boolean) {
  const { AdMob, BannerAdPosition, BannerAdSize, BannerAdPluginEvents } = await import('@capacitor-community/admob')
  admobReady ??= initAdMob().then(async () => {
    await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (s) => setAdHeight(s.height))
    await AdMob.showBanner({
      adId: ADS.test || !ADS.admobId ? ADMOB_TEST_BANNER : ADS.admobId,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: ADS.test,
    })
  })
  await admobReady
  if (visible) { await AdMob.resumeBanner() } else { await AdMob.hideBanner(); setAdHeight(0) }
}

/* ---------- Web: AdSense ---------- */
function loadAdSense(client: string) {
  if (document.getElementById('adsense-js')) return
  const s = document.createElement('script')
  s.id = 'adsense-js'
  s.async = true
  s.crossOrigin = 'anonymous'
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`
  document.head.appendChild(s)
}

function WebBanner() {
  const ref = useRef<HTMLModElement>(null)
  const real = !!(ADS.adsenseClient && ADS.adsenseSlot)
  useEffect(() => {
    if (!real) return
    loadAdSense(ADS.adsenseClient!)
    try { ((window as unknown as { adsbygoogle: unknown[] }).adsbygoogle ||= []).push({}) } catch { /* bloqueador de anúncios */ }
  }, [real])

  if (!real) return <div className="ad-test">Espaço de anúncio · 320×50 (modo de teste)</div>
  return (
    <ins ref={ref} className="adsbygoogle" style={{ display: 'inline-block', width: 320, height: 50 }}
      data-ad-client={ADS.adsenseClient} data-ad-slot={ADS.adsenseSlot} />
  )
}

/** Barra de anúncio. `visible` acompanha a barra de abas (some no treino e no onboarding). */
export function AdBanner({ visible }: { visible: boolean }) {
  useEffect(() => {
    if (!adsEnabled) { setAdHeight(0); return }
    if (isNative) { showNative(visible).catch(() => setAdHeight(0)); return }
    setAdHeight(visible ? 60 : 0, true)
  }, [visible])

  if (!adsEnabled || isNative || !visible) return null
  return <div className="ad-bar" role="complementary" aria-label="Publicidade"><WebBanner /></div>
}
