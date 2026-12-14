// FORGE — servidor do plano grátis
//  admobSsv:  o AdMob avisa aqui quando um vídeo premiado foi assistido até o fim (assinado pelo Google)
//  forgeIa:   GET  /estado → progresso do ciclo de 15 dias
//             POST /ficha  → gasta os vídeos e gera a ficha com o Claude Haiku (chave no Secret Manager)
import functions from '@google-cloud/functions-framework'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { montarEntrada, semanaDe, CAMPOS } from './ranking.js'
import { chaves, verificarSsv } from './ssv.js'
import { cicloAtual, custoProxima, MAX_FICHAS_CICLO, MAX_VIDEOS_CICLO, resumo } from './regras.js'
import { SCHEMA } from './schema.js'

initializeApp()
const fs = getFirestore()
const MODELO = process.env.MODELO || 'claude-haiku-5-5'
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
const AD_UNITS = (process.env.ADMOB_REWARDED_UNITS || '').split(',').map((s) => s.trim()).filter(Boolean)
const docIa = (uid) => fs.doc(`users/${uid}/private/ia`)

/* ---------- AdMob SSV ---------- */
functions.http('admobSsv', async (req, res) => {
  const query = req.originalUrl.split('?')[1] ?? ''
  if (!query) return res.status(200).send('ok') // teste de URL do console do AdMob
  try {
    const v = await verificarSsv(query, await chaves())
    if (!v.ok) { console.warn('SSV recusado:', v.motivo); return res.status(400).send(v.motivo) }
    const p = v.params
    const uid = p.get('user_id'); const tx = p.get('transaction_id'); const unit = p.get('ad_unit')
    if (!uid || !tx) return res.status(200).send('sem usuário')
    if (AD_UNITS.length && !AD_UNITS.some((u) => u.endsWith('/' + unit) || u === unit)) return res.status(200).send('bloco ignorado')
    await getAuth().getUser(uid) // usuário precisa existir
    await fs.runTransaction(async (t) => {
      const txRef = fs.doc(`admobTx/${tx}`)
      if ((await t.get(txRef)).exists) return // já contado
      const snap = await t.get(docIa(uid))
      const c = cicloAtual(snap.data(), Date.now())
      t.set(txRef, { uid, at: Date.now() })
      t.set(docIa(uid), { inicio: c.inicio, videos: Math.min(c.videos + 1, MAX_VIDEOS_CICLO), fichas: c.fichas, atualizado: Date.now() }, { merge: true })
    })
    res.status(200).send('ok')
  } catch (e) {
    console.error('SSV erro', e)
    res.status(500).send('erro')
  }
})

/* ---------- API do app ---------- */
const ORIGENS = new Set(['https://localhost', 'capacitor://localhost', 'http://localhost', 'https://forge-fitness-cdd01.web.app', 'https://forge-fitness-cdd01.firebaseapp.com', 'https://cardosogabrielr-bit.github.io'])

functions.http('forgeIa', async (req, res) => {
  const origin = req.get('origin') ?? ''
  if (ORIGENS.has(origin) || /^http:\/\/localhost:\d+$/.test(origin)) {
    res.set('Access-Control-Allow-Origin', origin); res.set('Vary', 'Origin')
    res.set('Access-Control-Allow-Headers', 'authorization, content-type'); res.set('Access-Control-Allow-Methods', 'GET, POST')
  }
  if (req.method === 'OPTIONS') return res.status(204).send('')

  let uid, admin = false
  try {
    const t = await getAuth().verifyIdToken((req.get('authorization') ?? '').replace(/^Bearer /, ''))
    uid = t.uid
    // contas liberadas (dono do app): geram sem vídeos
    admin = !!t.email && t.email_verified === true && ADMIN_EMAILS.includes(t.email.toLowerCase())
  } catch { return res.status(401).json({ erro: 'Entre na sua conta para usar a IA.' }) }
  const estadoDe = (c, gratisUsada) => (admin ? { ...resumo(c), admin: true, podeGerar: true, faltam: 0, custo: 0, limite: false } : resumo(c, gratisUsada))

  const rota = req.path.replace(/\/+$/, '')
  if (rota.endsWith('/ranking')) return ranking(req, res, uid)
  if (req.method === 'GET' && rota.endsWith('/estado')) {
    const d = (await docIa(uid).get()).data()
    return res.json(estadoDe(cicloAtual(d, Date.now()), !!d?.gratisUsada))
  }
  if (req.method !== 'POST' || !rota.endsWith('/ficha')) return res.status(404).json({ erro: 'rota' })

  const { system, user } = req.body ?? {}
  if (typeof system !== 'string' || typeof user !== 'string' || system.length > 120000 || user.length > 30000)
    return res.status(400).json({ erro: 'Pedido inválido.' })

  // Reserva os vídeos antes de chamar a IA (devolve se falhar); contas liberadas não gastam vídeos
  let custo = 0, usouGratis = false
  if (!admin) try {
    custo = await fs.runTransaction(async (t) => {
      const d = (await t.get(docIa(uid))).data()
      const c = cicloAtual(d, Date.now())
      if (!d?.gratisUsada) {
        // 1ª ficha grátis: a partir dela começa o ciclo de 15 dias para a próxima (5 vídeos)
        usouGratis = true
        t.set(docIa(uid), { inicio: Date.now(), videos: 0, fichas: 0, gratisUsada: true, atualizado: Date.now() }, { merge: true })
        return 0
      }
      const k = custoProxima(c)
      if (c.fichas >= MAX_FICHAS_CICLO) throw Object.assign(new Error('limite'), { http: 429 })
      if (c.videos < k) throw Object.assign(new Error('videos'), { http: 402, faltam: k - c.videos })
      t.set(docIa(uid), { inicio: c.inicio, videos: c.videos - k, fichas: c.fichas + 1, atualizado: Date.now() }, { merge: true })
      return k
    })
  } catch (e) {
    if (e.http === 402) return res.status(402).json({ erro: `Faltam ${e.faltam} vídeo(s) para liberar a ficha.`, faltam: e.faltam })
    if (e.http === 429) return res.status(429).json({ erro: 'Você já gerou o máximo de fichas deste ciclo de 15 dias.' })
    throw e
  }

  const devolver = () => usouGratis ? docIa(uid).update({ gratisUsada: false }).catch(() => undefined) : !custo ? Promise.resolve() : docIa(uid).update({ videos: FieldValue.increment(custo), fichas: FieldValue.increment(-1) }).catch(() => undefined)
  try {
    const r = await chamarClaude(system, user)
    await fs.collection('iaUso').add({ uid, admin, at: Date.now(), modelo: MODELO, in: r.usage?.input_tokens ?? 0, out: r.usage?.output_tokens ?? 0 })
    const d = (await docIa(uid).get()).data()
    res.json({ ficha: r.ficha, estado: estadoDe(cicloAtual(d, Date.now()), !!d?.gratisUsada) })
  } catch (e) {
    await devolver()
    console.error('IA erro', e)
    res.status(e.http ?? 502).json({ erro: e.publico ?? 'A IA não respondeu agora. Seus vídeos foram devolvidos; tente de novo.' })
  }
})

async function chamarClaude(system, user) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw Object.assign(new Error('sem chave'), { http: 503, publico: 'IA grátis indisponível no momento.' })
  for (let tentativa = 1; ; tentativa++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: MODELO, max_tokens: 8000, system,
        messages: [{ role: 'user', content: user }],
        tools: [{ name: 'criar_ficha', description: 'Registra a ficha de treino montada', input_schema: SCHEMA }],
        tool_choice: { type: 'tool', name: 'criar_ficha' },
      }),
    })
    if ([429, 500, 502, 503, 504, 529].includes(r.status) && tentativa < 4) { await new Promise((ok) => setTimeout(ok, 1500 * 2 ** tentativa)); continue }
    const j = await r.json()
    if (!r.ok) throw Object.assign(new Error(`Anthropic ${r.status}: ${j.error?.message}`), { http: 502 })
    const tool = j.content?.find((b) => b.type === 'tool_use')
    if (!tool) throw new Error('sem tool_use')
    return { ficha: tool.input, usage: j.usage }
  }
}

/* ---------- Ranking ---------- */
async function ranking(req, res, uid) {
  const col = fs.collection('ranking')
  const agora = Date.now()
  if (req.method === 'POST') {
    if (req.body?.sair) { await col.doc(uid).delete(); return res.json({ ok: true }) }
    const r = montarEntrada(req.body, agora)
    if (r.erro) return res.status(400).json({ erro: r.erro })
    await col.doc(uid).set(r.doc)
    return res.json({ ok: true })
  }
  const tipo = CAMPOS[req.query.tipo] ? req.query.tipo : 'total'
  const campo = CAMPOS[tipo]
  const semana = semanaDe(agora)
  let q = col.orderBy(campo, 'desc').limit(tipo === 'semana' ? 300 : 100)
  const snap = await q.get()
  let lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  if (tipo === 'semana') lista = lista.filter((x) => x.semana === semana && x.semanaXp > 0).slice(0, 100)
  const me = (await col.doc(uid).get()).data() ?? null
  let posicao = null
  if (me) {
    const i = lista.findIndex((x) => x.id === uid)
    if (i >= 0) posicao = i + 1
    else if (tipo !== 'semana') posicao = (await col.where(campo, '>', me[campo]).count().get()).data().count + 1
  }
  const pub = (x) => ({ nome: x.nome, forLv: x.forLv, vigLv: x.vigLv, total: x.total, forXp: x.forXp, vigXp: x.vigXp, xp: x.xp, semanaXp: x.semana === semana ? x.semanaXp : 0, eu: x.id === uid })
  res.set('Cache-Control', 'no-store')
  return res.json({ tipo, lista: lista.map(pub), eu: me ? { ...pub({ ...me, id: uid }), posicao } : null, participantes: (await col.count().get()).data().count })
}
