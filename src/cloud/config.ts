/*
 * Configuração web do Firebase (projeto forge-fitness-cdd01). Esses valores NÃO são segredos:
 * ficam no app publicado de qualquer forma. A proteção dos dados vem das regras do Firestore
 * (firestore.rules) e dos domínios autorizados no Firebase Authentication.
 * Variáveis VITE_FIREBASE_* (.env / GitHub Actions) têm prioridade, se definidas.
 */
const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyDYpvp7ht1sASUvnzgJWoCD54jPX7lHix4',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'forge-fitness-cdd01.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'forge-fitness-cdd01',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'forge-fitness-cdd01.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '397040987125',
  appId: env.VITE_FIREBASE_APP_ID || '1:397040987125:web:4526efe031d055dd024ebc',
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || 'G-06MCV64XMJ',
}

export const cloudConfigured = !!(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId)
