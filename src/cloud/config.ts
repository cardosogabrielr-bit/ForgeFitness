/*
 * Configuração web do Firebase (projeto forge-fitness-cdd01). Esses valores NÃO são segredos:
 * ficam no app publicado de qualquer forma. A proteção dos dados vem das regras do Firestore
 * (firestore.rules) e dos domínios autorizados no Firebase Authentication.
 * Variáveis VITE_FIREBASE_* (.env / GitHub Actions) têm prioridade, se definidas.
 */
const env = import.meta.env

/** O app está no Firebase Hosting (forge-fitness-cdd01.web.app / .firebaseapp.com)? */
export const HOSTED = typeof location !== 'undefined' && /^forge-fitness-cdd01\.(web\.app|firebaseapp\.com)$/.test(location.hostname)
export const APP_URL = 'https://forge-fitness-cdd01.web.app/'

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyDYpvp7ht1sASUvnzgJWoCD54jPX7lHix4',
  // No Firebase Hosting o login roda no próprio domínio (necessário para o Safari/iPhone)
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || (HOSTED ? location.host : 'forge-fitness-cdd01.firebaseapp.com'),
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'forge-fitness-cdd01',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'forge-fitness-cdd01.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '397040987125',
  appId: env.VITE_FIREBASE_APP_ID || '1:397040987125:web:4526efe031d055dd024ebc',
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || 'G-06MCV64XMJ',
}

export const cloudConfigured = !!(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId)
