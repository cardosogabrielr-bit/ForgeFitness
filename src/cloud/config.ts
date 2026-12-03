/*
 * Configuração web do Firebase. Esses valores NÃO são segredos: eles ficam no app
 * publicado de qualquer forma. A proteção dos dados vem das regras do Firestore
 * (firestore.rules) e dos domínios autorizados no Firebase Authentication.
 *
 * Preencha aqui ou com variáveis VITE_FIREBASE_* (.env / GitHub Actions).
 */
const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env.VITE_FIREBASE_APP_ID ?? '',
}

export const cloudConfigured = !!(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId)
