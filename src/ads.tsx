import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { isPremium, usePremium } from './cloud/premium'

/*
 * Banner de anúncio fixo abaixo da barra de abas.
 * - Android (app nativo): AdMob via @capacitor-community/admob
 * - Web/PWA (iPhone e PC): Google AdSense
 * Sem IDs configurados, nenhum espaço é reservado e nada é carregado.
 *
 * IDs: AdMob já configurado abaixo (pode ser sobrescrito por VITE_ADMOB_BANNER_ANDROID).
 * AdSense (web) via .env ou variáveis do GitHub Actions:
 *   VITE_ADSENSE_CLIENT       = ca-pub-XXXXXXXXXXXXXXXX
 *   VITE_ADSENSE_SLOT         = 1234567890
 * Modo de teste (anúncios de teste do Google): automático em `npm run dev`, com VITE_ADS_TEST=1,
 * ou abrindo o app com ?ads=teste (desliga com ?ads=off).
 */

// IDs da conta AdMob do FORGE (não são segredos: ficam dentro do app publicado)
export const ADMOB_APP_ID = 'ca-app-pub-1853804616122123~2818494082' // também no AndroidManifest.xml
const ADMOB_BANNER_ID = 'ca-app-pub-1853804616122123/4447058495'
// Blocos em tela cheia: premiado "Ficha IA" (com verificação no servidor) e intersticial "Pós-treino"
const ADMOB_REWARDED_ID = 'ca-app-pub-1853804616122123/7165603058'
const ADMOB_INTERSTITIAL_ID = 'ca-app-pub-1853804616122123/9001428905'
// IDs oficiais de teste do Google (usar em desenvolvimento)
const ADMOB_TEST_BANNER = 'ca-app-pub-3940256099942544/9214589741'
const ADMOB_TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917'
const ADMOB_TEST_INTERSTITIAL = 'ca-app-pub-3940256099942544/1033173712'
const env = import.meta.env
const isNative = Capacitor.isNativePlatform()

function testMode(): boolean {
  if (env.DEV || env.VITE_ADS_TEST === '1') return true // builds de desenvolvimento nunca mostram anúncios reais
  try {
    const q = new URLSearchParams(location.search).get('ads')
    if (q === 'teste') localStorage.setItem('forge-ads-test', '1')
    if (q === 'off') localStorage.removeItem('forge-ads-test')
    return localStorage.getItem('forge-ads-test') === '1'
  } catch { return false }
}

export const ADS = {
  test: testMode(),
  admobId: (env.VITE_ADMOB_BANNER_ANDROID as string | undefined) || ADMOB_BANNER_ID,
  adsenseClient: env.VITE_ADSENSE_CLIENT as string | undefined,
  adsenseSlot: env.VITE_ADSENSE_SLOT as string | undefined,
}

export const adsEnabled = isNative ? !!(ADS.admobId || ADS.test) : !!((ADS.adsenseClient && ADS.adsenseSlot) || ADS.test)

// Faixa de separação entre a barra de abas e o anúncio (orientação da AdMob: não colar banner em botões)
const AD_GAP = 8
const setAdHeight = (px: number, withSafeArea = false) => {
  const root = document.documentElement
  const h = px ? px + AD_GAP : 0
  root.style.setProperty('--ad-h', h && withSafeArea ? `calc(${h}px + env(safe-area-inset-bottom, 0px))` : `${h}px`)
  root.classList.toggle('has-ad', px > 0)
}

/* ---------- Android: AdMob ---------- */
let admobReady: Promise<void> | null = null
let admobInit: Promise<void> | null = null
const ensureAdMob = () => (admobInit ??= initAdMob())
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
  admobReady ??= ensureAdMob().then(async () => {
    await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (s) => setAdHeight(s.height))
    await AdMob.showBanner({
      adId: ADS.test ? ADMOB_TEST_BANNER : ADS.admobId,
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
export function AdBanner({ visible: show }: { visible: boolean }) {
  const prem = usePremium()
  const visible = show && !(prem?.ativo && prem.ate > Date.now()) // Premium: sem anúncios
  useEffect(() => {
    if (!adsEnabled) { setAdHeight(0); return }
    if (isNative) { showNative(visible).catch(() => setAdHeight(0)); return }
    setAdHeight(visible ? 60 : 0, true)
  }, [visible])

  if (!adsEnabled || isNative || !visible) return null
  return <div className="ad-bar" role="complementary" aria-label="Publicidade"><WebBanner /></div>
}

/* ---------- Tela cheia (só no app Android) ---------- */
const realId = (id: string) => !!id && !id.includes('PENDENTE')
const rewardedId = () => (ADS.test || !realId(ADMOB_REWARDED_ID) ? ADMOB_TEST_REWARDED : ADMOB_REWARDED_ID)
/** Vídeos premiados disponíveis (app nativo; em teste usa o bloco de teste do Google) */
export const rewardedAvailable = isNative

/**
 * Mostra um vídeo premiado. O servidor recebe a confirmação direto do Google (SSV) com o `userId`.
 * Resolve true se a pessoa assistiu até ganhar a recompensa.
 */
export async function showRewarded(userId: string): Promise<boolean> {
  if (!isNative) return false
  await ensureAdMob()
  const { AdMob, RewardAdPluginEvents } = await import('@capacitor-community/admob')
  let earned = false
  const subs = [
    await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true }),
  ]
  try {
    await AdMob.prepareRewardVideoAd({ adId: rewardedId(), isTesting: ADS.test || !realId(ADMOB_REWARDED_ID), ssv: { userId } })
    await new Promise<void>((resolve, reject) => {
      AdMob.addListener(RewardAdPluginEvents.Dismissed, () => resolve()).then((h) => subs.push(h))
      AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => reject(new Error('O vídeo não pôde ser exibido.'))).then((h) => subs.push(h))
      AdMob.showRewardVideoAd().catch(reject)
    })
    return earned
  } finally {
    subs.forEach((h) => h.remove())
  }
}

const INTERSTITIAL_GAP = 3 * 3600 * 1000 // no máximo 1 a cada 3 horas
/** Anúncio em tela cheia depois de concluir o treino (Android). Nunca bloqueia a navegação. */
export async function maybeShowInterstitial() {
  if (!isNative || isPremium()) return
  try {
    const last = Number(localStorage.getItem('forge-last-interstitial') || 0)
    if (Date.now() - last < INTERSTITIAL_GAP) return
    await ensureAdMob()
    const { AdMob } = await import('@capacitor-community/admob')
    const test = ADS.test || !realId(ADMOB_INTERSTITIAL_ID)
    await AdMob.prepareInterstitial({ adId: test ? ADMOB_TEST_INTERSTITIAL : ADMOB_INTERSTITIAL_ID, isTesting: test })
    await AdMob.showInterstitial()
    localStorage.setItem('forge-last-interstitial', String(Date.now()))
  } catch { /* sem anúncio disponível: segue normalmente */ }
}
