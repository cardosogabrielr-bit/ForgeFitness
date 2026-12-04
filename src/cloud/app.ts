import type { FirebaseApp } from 'firebase/app'
import { firebaseConfig } from './config'

/** Instância única do Firebase, carregada sob demanda (compartilhada por login, sync e Analytics) */
let appPromise: Promise<FirebaseApp> | null = null
export function firebaseApp(): Promise<FirebaseApp> {
  appPromise ??= import('firebase/app').then(({ initializeApp, getApps }) => getApps()[0] ?? initializeApp(firebaseConfig))
  return appPromise
}
