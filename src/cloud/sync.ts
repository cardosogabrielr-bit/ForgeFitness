/*
 * Login (Firebase Auth) + sincronização local-first (Dexie ⇄ Firestore).
 *
 * - O banco local continua sendo a fonte do app: tudo funciona offline.
 * - Cada registro tem updatedAt; vale a versão mais recente (last-write-wins).
 * - Ganchos do Dexie enfileiram cada mudança local para envio; listeners do Firestore
 *   aplicam em tempo real as mudanças vindas de outros aparelhos.
 * - Exclusões viram "lápides" ({deleted: true}) para propagar entre aparelhos.
 * - Estrutura no Firestore: users/{uid}/{tabela}/{id} → { updatedAt, deleted, json }
 * - A chave de IA (meta 'ai') e controles internos nunca sobem.
 */
import type { User } from 'firebase/auth'
import type { Unsubscribe } from 'firebase/firestore'
import type { Transaction } from 'dexie'
import { db } from '../db'
import { APP_URL, HOSTED, cloudConfigured } from './config'
import { firebaseApp } from './app'
import { track } from './analytics'

/* ---------- Estado observável ---------- */

export type CloudStatus = 'off' | 'signed-out' | 'syncing' | 'synced' | 'offline' | 'error'
export interface CloudState {
  status: CloudStatus
  user: { uid: string; email: string | null; name: string | null; photo: string | null; verified: boolean } | null
  lastSync: number | null
  error: string | null
}
let state: CloudState = { status: cloudConfigured ? 'signed-out' : 'off', user: null, lastSync: null, error: null }
const listeners = new Set<() => void>()
const setState = (patch: Partial<CloudState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()) }
export const cloudStore = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
}

/* ---------- Tabelas sincronizadas ---------- */

type TableName = 'plans' | 'sessions' | 'exercises' | 'bodyLogs' | 'meta'
const TABLES: TableName[] = ['plans', 'sessions', 'exercises', 'bodyLogs', 'meta']
type Rec = Record<string, unknown> & { updatedAt?: number }

/** Quais registros vão para a nuvem */
function shouldSync(table: TableName, rec: Rec | undefined, key: string): boolean {
  if (table === 'meta') return key === 'profile'
  if (table === 'exercises') return !!rec && (rec.custom === true || !!rec.notes || !!rec.settings || !!rec.brand) // catálogo vem do app; só personalizados e anotações
  return true
}
const recUpdatedAt = (table: TableName, rec: Rec | undefined) =>
  (table === 'meta' ? (rec?.value as Rec | undefined)?.updatedAt : rec?.updatedAt) ?? 0
const keyOf = (table: TableName) => (table === 'meta' ? 'key' : 'id')

/* ---------- Fila de envio ---------- */

const pending = new Map<string, { table: TableName; id: string }>()
let flushTimer: ReturnType<typeof setTimeout> | null = null
const REMOTE_TX = '__forgeRemote'

function enqueue(table: TableName, id: string) {
  if (!state.user) return
  pending.set(`${table}/${id}`, { table, id })
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(() => { flush().catch(onError) }, 800)
}

/* ---------- Ganchos do Dexie (registrados uma vez) ---------- */

let hooksInstalled = false
function installHooks() {
  if (hooksInstalled) return
  hooksInstalled = true
  const isRemote = (tx: Transaction) => !!(tx as unknown as Record<string, unknown>)[REMOTE_TX]
  for (const t of TABLES) {
    const table = db.table(t)
    table.hook('creating', (key, _obj, tx) => { if (!isRemote(tx)) enqueue(t, String(key)) })
    table.hook('updating', (mods, key, _obj, tx) => {
      if (isRemote(tx)) return undefined
      enqueue(t, String(key))
      // Garante updatedAt em toda alteração local (ex.: modify() que não o define)
      if (t !== 'meta' && !('updatedAt' in (mods as object))) return { updatedAt: Date.now() }
      return undefined
    })
    table.hook('deleting', (key, _obj, tx) => { if (!isRemote(tx)) enqueue(t, String(key)) })
  }
}

/* ---------- Firebase (carregado sob demanda) ---------- */

type FB = {
  auth: typeof import('firebase/auth'); fs: typeof import('firebase/firestore')
  authInst: import('firebase/auth').Auth; dbInst: import('firebase/firestore').Firestore
}
let fbPromise: Promise<FB> | null = null
function firebase(): Promise<FB> {
  fbPromise ??= (async () => {
    const [app, auth, fs] = await Promise.all([firebaseApp(), import('firebase/auth'), import('firebase/firestore')])
    const authInst = auth.getAuth(app)
    authInst.languageCode = 'pt-BR'
    return { auth, fs, authInst, dbInst: fs.getFirestore(app) }
  })()
  return fbPromise
}

/* ---------- Envio ---------- */

const remoteIndex = new Map<string, number>() // updatedAt conhecido na nuvem por registro

async function flush() {
  const user = state.user
  if (!user || !pending.size) return
  if (!navigator.onLine) { setState({ status: 'offline' }); return }
  const { fs, dbInst } = await firebase()
  const items = [...pending.values()]
  pending.clear()
  setState({ status: 'syncing' })
  for (let i = 0; i < items.length; i += 400) {
    const batch = fs.writeBatch(dbInst)
    let n = 0
    for (const { table, id } of items.slice(i, i + 400)) {
      const rec = (await db.table(table).get(id)) as Rec | undefined
      const ref = fs.doc(dbInst, 'users', user.uid, table, id)
      if (!rec) {
        if (!remoteIndex.has(`${table}/${id}`)) continue // nunca subiu: nada a apagar
        const now = Date.now()
        batch.set(ref, { updatedAt: now, deleted: true, json: null })
        remoteIndex.set(`${table}/${id}`, now); n++
        continue
      }
      if (!shouldSync(table, rec, id)) continue
      const updatedAt = recUpdatedAt(table, rec) || Date.now()
      batch.set(ref, { updatedAt, deleted: false, json: JSON.stringify(rec) })
      remoteIndex.set(`${table}/${id}`, updatedAt); n++
    }
    if (n) await batch.commit()
  }
  setState({ status: 'synced', lastSync: Date.now(), error: null })
}

/* ---------- Recebimento em tempo real ---------- */

let unsubs: Unsubscribe[] = []

const LINK_KEY = 'forge-linked-uid'
const linkedUid = () => { try { return localStorage.getItem(LINK_KEY) } catch { return null } }
const setLinked = (uid: string | null) => { try { if (uid) localStorage.setItem(LINK_KEY, uid); else localStorage.removeItem(LINK_KEY) } catch { /* sem storage */ } }

async function applyRemote(table: TableName, changes: { id: string; updatedAt: number; deleted: boolean; json: string | null }[], forceRemote = false) {
  await db.transaction('rw', db.table(table), async (tx) => {
    (tx as unknown as Record<string, unknown>)[REMOTE_TX] = true
    for (const c of changes) {
      const local = (await db.table(table).get(c.id)) as Rec | undefined
      const localAt = recUpdatedAt(table, local)
      if (local && localAt >= c.updatedAt && !forceRemote) continue // local é igual ou mais novo
      if (c.deleted) { if (local) await db.table(table).delete(c.id); continue }
      if (c.json) await db.table(table).put(JSON.parse(c.json))
    }
  })
}

async function startListening(uid: string) {
  const { fs, dbInst } = await firebase()
  stopListening()
  let firstPending = TABLES.length
  // Primeira vez deste aparelho nesta conta: o perfil da nuvem prevalece sobre o local
  // (evita que o onboarding feito antes do login sobrescreva o perfil verdadeiro)
  const firstLink = linkedUid() !== uid
  setState({ status: 'syncing' })
  for (const table of TABLES) {
    let first = true
    const unsub = fs.onSnapshot(fs.collection(dbInst, 'users', uid, table), { includeMetadataChanges: false }, async (snap) => {
      const changes = snap.docChanges()
        .filter((c) => c.type !== 'removed')
        .map((c) => {
          const d = c.doc.data() as { updatedAt?: number; deleted?: boolean; json?: string | null }
          remoteIndex.set(`${table}/${c.doc.id}`, d.updatedAt ?? 0)
          return { id: c.doc.id, updatedAt: d.updatedAt ?? 0, deleted: !!d.deleted, json: d.json ?? null }
        })
      const force = first && firstLink && table === 'meta'
      try { if (changes.length) await applyRemote(table, changes, force) } catch (e) { onError(e) }
      if (first) {
        first = false
        // Primeira leitura: sobe o que existe só aqui ou está mais novo aqui
        const all = (await db.table(table).toArray()) as Rec[]
        for (const rec of all) {
          const id = String(rec[keyOf(table)])
          if (!shouldSync(table, rec, id)) continue
          if (force && remoteIndex.has(`${table}/${id}`)) continue
          if (recUpdatedAt(table, rec) > (remoteIndex.get(`${table}/${id}`) ?? -1)) {
            pending.set(`${table}/${id}`, { table, id })
          }
        }
        if (--firstPending === 0) { await flush(); setLinked(uid); setState({ status: 'synced', lastSync: Date.now() }) }
      } else setState({ status: 'synced', lastSync: Date.now() })
    }, onError)
    unsubs.push(unsub)
  }
}

function stopListening() { unsubs.forEach((u) => u()); unsubs = [] }

/* ---------- Ciclo de vida ---------- */

function onError(e: unknown) {
  console.error('[FORGE sync]', e)
  setState({ status: navigator.onLine ? 'error' : 'offline', error: authMessage(e) })
}

let started = false
/** Chamado na abertura do app: restaura a sessão e começa a sincronizar */
export async function initCloud() {
  if (!cloudConfigured || started) return
  started = true
  installHooks()
  const { auth, authInst } = await firebase()
  finishRedirect(auth, authInst)
  auth.onAuthStateChanged(authInst, (u: User | null) => {
    if (!u) { stopListening(); remoteIndex.clear(); setState({ status: 'signed-out', user: null }); return }
    setState({ user: { uid: u.uid, email: u.email, name: u.displayName, photo: u.photoURL, verified: u.emailVerified } })
    startListening(u.uid).catch(onError)
  })
  window.addEventListener('online', () => { if (state.user) { setState({ status: 'syncing' }); flush().catch(onError) } })
  window.addEventListener('offline', () => { if (state.user) setState({ status: 'offline' }) })
}

/* ---------- Ações de conta ---------- */

/** Celular, app instalado na tela inicial ou navegador embutido: popup é instável → redirect */
function preferRedirect() {
  const ua = navigator.userAgent
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  return standalone || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua))
}

export async function signInGoogle() {
  // No endereço antigo (GitHub Pages) o Google não funciona no celular: leva para o novo endereço
  if (!HOSTED && location.hostname.endsWith('github.io') && preferRedirect()) {
    location.href = APP_URL + '#/perfil'
    return
  }
  const { auth, authInst } = await firebase()
  const provider = new auth.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  if (HOSTED && preferRedirect()) {
    sessionStorage.setItem('forge-google-redirect', '1')
    await auth.signInWithRedirect(authInst, provider) // volta para o app; o resultado é lido em initCloud
    return
  }
  try {
    const cred = await auth.signInWithPopup(authInst, provider)
    const isNew = auth.getAdditionalUserInfo(cred)?.isNewUser
    track(isNew ? 'sign_up' : 'login', { method: 'google' })
  } catch (e) {
    const code = (e as { code?: string })?.code
    if (HOSTED && (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')) {
      sessionStorage.setItem('forge-google-redirect', '1')
      await auth.signInWithRedirect(authInst, provider)
      return
    }
    throw e
  }
}

/** Conclui o login com Google que voltou por redirect */
async function finishRedirect(auth: typeof import('firebase/auth'), authInst: import('firebase/auth').Auth) {
  try {
    const cred = await auth.getRedirectResult(authInst)
    if (cred) {
      const isNew = auth.getAdditionalUserInfo(cred)?.isNewUser
      track(isNew ? 'sign_up' : 'login', { method: 'google' })
    }
  } catch (e) {
    if (sessionStorage.getItem('forge-google-redirect')) onError(e)
  } finally {
    sessionStorage.removeItem('forge-google-redirect')
  }
}
export async function signInEmail(email: string, password: string) {
  const { auth, authInst } = await firebase()
  await auth.signInWithEmailAndPassword(authInst, email.trim(), password)
  track('login', { method: 'email' })
}
export async function signUpEmail(name: string, email: string, password: string) {
  const { auth, authInst } = await firebase()
  const cred = await auth.createUserWithEmailAndPassword(authInst, email.trim(), password)
  if (name.trim()) await auth.updateProfile(cred.user, { displayName: name.trim() })
  await auth.sendEmailVerification(cred.user).catch(() => undefined)
  track('sign_up', { method: 'email' })
  setState({ user: { uid: cred.user.uid, email: cred.user.email, name: name.trim() || null, photo: null, verified: false } })
}
export async function resetPassword(email: string) {
  const { auth, authInst } = await firebase()
  await auth.sendPasswordResetEmail(authInst, email.trim())
}
/** Sai da conta. Com clearLocal, apaga os dados deste aparelho (eles continuam na nuvem). */
export async function signOutCloud(clearLocal: boolean) {
  await flush().catch(() => undefined)
  const { auth, authInst } = await firebase()
  await auth.signOut(authInst)
  setLinked(null)
  if (clearLocal) {
    await db.transaction('rw', [db.plans, db.sessions, db.bodyLogs, db.meta, db.exercises], async (tx) => {
      (tx as unknown as Record<string, unknown>)[REMOTE_TX] = true
      await Promise.all([db.plans.clear(), db.sessions.clear(), db.bodyLogs.clear(), db.meta.delete('profile')])
      await db.exercises.filter((e) => e.custom).delete()
      await db.exercises.toCollection().modify((e) => { delete e.notes })
    })
  }
}
/** Token da conta (para o servidor do FORGE) */
export async function idToken(): Promise<string | null> {
  if (!cloudConfigured) return null
  const { authInst } = await firebase()
  return authInst.currentUser ? authInst.currentUser.getIdToken() : null
}
export const currentUid = () => state.user?.uid ?? null

export async function syncNow() { if (state.user) { await flush(); setState({ status: 'synced', lastSync: Date.now() }) } }

/* ---------- Mensagens de erro em português ---------- */

export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-email': 'E-mail inválido.',
    'auth/web-storage-unsupported': 'O navegador está bloqueando o armazenamento. Desative a navegação privada e tente de novo.',
    'auth/missing-password': 'Digite a senha.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Tente entrar.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'Não há conta com esse e-mail.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    'auth/popup-closed-by-user': 'A janela de login foi fechada antes de terminar.',
    'auth/popup-blocked': 'O navegador bloqueou a janela de login. Permita pop-ups para este site.',
    'auth/cancelled-popup-request': 'Login cancelado.',
    'auth/network-request-failed': 'Sem conexão com a internet.',
    'auth/unauthorized-domain': 'Este endereço não está autorizado para login com Google. Use forge-fitness-cdd01.web.app.',
    'auth/operation-not-allowed': 'Esse método de login não está ativado no Firebase.',
    'permission-denied': 'Sem permissão para acessar os dados na nuvem (confira as regras do Firestore).',
    unavailable: 'Serviço de sincronização indisponível no momento.',
  }
  return map[code] ?? (e instanceof Error ? e.message : 'Erro desconhecido.')
}

