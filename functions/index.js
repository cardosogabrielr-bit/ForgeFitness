// FORGE — servidor do plano grátis
//  admobSsv:  o AdMob avisa aqui quando um vídeo premiado foi assistido até o fim (assinado pelo Google)
//  forgeIa:   GET  /estado → progresso do ciclo de 15 dias
//             POST /ficha  → gasta os vídeos e gera a ficha com o Claude Haiku (chave no Secret Manager)
import functions from '@google-cloud/functions-framework'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { resumir } from './stats.js'
import { montarEntrada, semanaDe, CAMPOS } from './ranking.js'
import { chaves, verificarSsv } from './ssv.js'
import { cicloAtual, custoProxima, MAX_FICHAS_CICLO, MAX_VIDEOS_CICLO, resumo } from './regras.js'
import { SCHEMA } from './schema.js'
import { assinaturaOk, IA_PREMIUM_MES, mp, pedidoAssinatura, premiumAtivo, PRECOS, SEM_PRAZO, validade, validadeDe } from './premium.js'

initializeApp()
const fs = getFirestore()
const MODELO = process.env.MODELO || 'claude-haiku-5-5'
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
const AD_UNITS = (process.env.ADMOB_REWARDED_UNITS || '').split(',').map((s) => s.trim()).filter(Boolean)
const docIa = (uid) => fs.doc(`users/${uid}/private/ia`)
const docPremium = (uid) => fs.doc(`users/${uid}/private/premium`)
const SITE = process.env.SITE_URL || 'https://forge-fitness-cdd01.web.app'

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
  const prem = (await docPremium(uid).get()).data()
  const premium = premiumAtivo(prem)
  const estadoDe = (c, gratisUsada, d) => {
    if (admin) return { ...resumo(c), admin: true, podeGerar: true, faltam: 0, custo: 0, limite: false, premium }
    if (premium) {
      const usadas = premUsadas(d)
      return { ...resumo(c, gratisUsada), premium: true, podeGerar: usadas < IA_PREMIUM_MES, faltam: 0, custo: 0, limite: usadas >= IA_PREMIUM_MES, premiumRestantes: IA_PREMIUM_MES - usadas }
    }
    return { ...resumo(c, gratisUsada), premium: false }
  }

  const rota = req.path.replace(/\/+$/, '')
  if (rota.endsWith('/ranking')) return ranking(req, res, uid, premium)
  if (rota.includes('/admin/stats')) return admin ? adminStats(res) : res.status(403).json({ erro: 'Somente o admin.' })
  if (rota.includes('/admin/premium')) return admin ? adminPremium(req, res, uid) : res.status(403).json({ erro: 'Somente o admin.' })
  if (rota.includes('/premium')) return premiumApi(req, res, uid, rota, prem, admin)
  if (req.method === 'GET' && rota.endsWith('/estado')) {
    const d = (await docIa(uid).get()).data()
    return res.json(estadoDe(cicloAtual(d, Date.now()), !!d?.gratisUsada, d))
  }
  if (req.method !== 'POST' || !rota.endsWith('/ficha')) return res.status(404).json({ erro: 'rota' })

  const { system, user } = req.body ?? {}
  if (typeof system !== 'string' || typeof user !== 'string' || system.length > 120000 || user.length > 30000)
    return res.status(400).json({ erro: 'Pedido inválido.' })

  // Reserva os vídeos antes de chamar a IA (devolve se falhar); contas liberadas não gastam vídeos
  let custo = 0, usouGratis = false, usouPremium = false
  if (!admin) try {
    custo = await fs.runTransaction(async (t) => {
      const d = (await t.get(docIa(uid))).data()
      const c = cicloAtual(d, Date.now())
      if (premium) {
        // Premium: sem vídeos, até IA_PREMIUM_MES fichas a cada 30 dias
        const usadas = premUsadas(d)
        if (usadas >= IA_PREMIUM_MES) throw Object.assign(new Error('limite'), { http: 429, premium: true })
        const inicio = d?.premInicio && Date.now() - d.premInicio < 30 * 86400000 ? d.premInicio : Date.now()
        t.set(docIa(uid), { premInicio: inicio, premFichas: usadas + 1, gratisUsada: true, atualizado: Date.now() }, { merge: true })
        usouPremium = true
        return 0
      }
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
    if (e.http === 429) return res.status(429).json({ erro: e.premium ? `Você já gerou ${IA_PREMIUM_MES} fichas com IA nos últimos 30 dias.` : 'Você já gerou o máximo de fichas deste ciclo de 15 dias.' })
    throw e
  }

  const devolver = () => usouPremium ? docIa(uid).update({ premFichas: FieldValue.increment(-1) }).catch(() => undefined) : usouGratis ? docIa(uid).update({ gratisUsada: false }).catch(() => undefined) : !custo ? Promise.resolve() : docIa(uid).update({ videos: FieldValue.increment(custo), fichas: FieldValue.increment(-1) }).catch(() => undefined)
  try {
    const r = await chamarClaude(system, user)
    await fs.collection('iaUso').add({ uid, admin, at: Date.now(), modelo: MODELO, in: r.usage?.input_tokens ?? 0, out: r.usage?.output_tokens ?? 0 })
    const d = (await docIa(uid).get()).data()
    res.json({ ficha: r.ficha, estado: estadoDe(cicloAtual(d, Date.now()), !!d?.gratisUsada, d) })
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
async function ranking(req, res, uid, premium = false) {
  const col = fs.collection('ranking')
  const agora = Date.now()
  if (req.method === 'POST') {
    if (req.body?.sair) { await col.doc(uid).delete(); return res.json({ ok: true }) }
    const r = montarEntrada(req.body, agora)
    if (r.erro) return res.status(400).json({ erro: r.erro })
    await col.doc(uid).set({ ...r.doc, premium })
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
  const pub = (x) => ({ premium: !!x.premium, nome: x.nome, forLv: x.forLv, vigLv: x.vigLv, total: x.total, forXp: x.forXp, vigXp: x.vigXp, xp: x.xp, semanaXp: x.semana === semana ? x.semanaXp : 0, eu: x.id === uid })
  res.set('Cache-Control', 'no-store')
  return res.json({ tipo, lista: lista.map(pub), eu: me ? { ...pub({ ...me, id: uid }), posicao } : null, participantes: (await col.count().get()).data().count })
}

/* ---------- Premium (Mercado Pago) ---------- */
function premUsadas(d) {
  return d?.premInicio && Date.now() - d.premInicio < 30 * 86400000 ? d.premFichas ?? 0 : 0
}

async function atualizarDeMp(preId) {
  const pre = await mp(`/preapproval/${encodeURIComponent(preId)}`)
  const uid = pre.external_reference
  if (!uid) return null
  const ref = docPremium(uid)
  await fs.runTransaction(async (t) => {
    const atual = (await t.get(ref)).data() ?? {}
    // ignora avisos de uma assinatura antiga se já existe outra ativa
    if (atual.mpId && atual.mpId !== pre.id && atual.mpStatus === 'authorized' && pre.status !== 'authorized') return
    t.set(ref, {
      mpId: pre.id, mpStatus: pre.status, plano: pre.auto_recurring?.frequency === 12 ? 'anual' : 'mensal',
      ate: validadeDe(pre, atual.ate), fonte: 'mercadopago', atualizado: Date.now(),
    }, { merge: true })
  })
  return uid
}

async function premiumApi(req, res, uid, rota, prem, admin = false) {
  const precos = { mensal: PRECOS.mensal.valor, anual: PRECOS.anual.valor }
  const estado = (d) => ({ ativo: premiumAtivo(d), ate: validade(d), plano: d?.plano ?? (d?.adminAte ? 'cortesia' : null), status: d?.mpStatus ?? null, cortesia: (d?.adminAte ?? 0) > Date.now(), precos, admin })
  try {
    if (req.method === 'GET') return res.json(estado(prem))
    if (rota.endsWith('/assinar')) {
      const plano = req.body?.plano === 'anual' ? 'anual' : 'mensal'
      const email = String(req.body?.email ?? '').trim().toLowerCase()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ erro: 'Informe o e-mail da sua conta Mercado Pago.' })
      if (premiumAtivo(prem) && prem.mpStatus === 'authorized') return res.status(409).json({ erro: 'Você já tem uma assinatura ativa.' })
      const pre = await mp('/preapproval', { method: 'POST', body: pedidoAssinatura({ plano, email, uid, voltar: `${SITE}/?premium=retorno` }) })
      await docPremium(uid).set({ mpId: pre.id, mpStatus: pre.status, plano, email, criado: Date.now() }, { merge: true })
      return res.json({ url: pre.init_point })
    }
    if (rota.endsWith('/verificar')) {
      if (prem?.mpId) await atualizarDeMp(prem.mpId)
      return res.json(estado((await docPremium(uid).get()).data()))
    }
    if (rota.endsWith('/cancelar')) {
      if (!prem?.mpId) return res.status(400).json({ erro: 'Nenhuma assinatura encontrada.' })
      await mp(`/preapproval/${encodeURIComponent(prem.mpId)}`, { method: 'PUT', body: { status: 'cancelled' } })
      await atualizarDeMp(prem.mpId)
      return res.json(estado((await docPremium(uid).get()).data()))
    }
    return res.status(404).json({ erro: 'rota' })
  } catch (e) {
    console.error('premium', e)
    return res.status(e.http ?? 500).json({ erro: e.publico ?? 'Erro ao falar com o Mercado Pago.' })
  }
}

/* Webhook do Mercado Pago: avisa mudanças da assinatura e das cobranças */
functions.http('mpWebhook', async (req, res) => {
  try {
    const tipo = req.query.type ?? req.query.topic ?? req.body?.type ?? ''
    const dataId = String(req.query['data.id'] ?? req.body?.data?.id ?? req.query.id ?? '')
    if (!assinaturaOk({ header: req.get('x-signature'), requestId: req.get('x-request-id'), dataId, segredo: process.env.MP_WEBHOOK_SECRET }))
      return res.status(401).send('assinatura')
    if (!dataId) return res.status(200).send('ok')
    if (/preapproval/.test(tipo) && !/authorized_payment/.test(tipo)) await atualizarDeMp(dataId)
    else if (/authorized_payment/.test(tipo)) {
      const pg = await mp(`/authorized_payments/${encodeURIComponent(dataId)}`)
      if (pg.preapproval_id) await atualizarDeMp(pg.preapproval_id)
    }
    res.status(200).send('ok')
  } catch (e) {
    console.error('mpWebhook', e)
    res.status(500).send('erro')
  }
})

/* ---------- Admin: dar/tirar Premium de cortesia ---------- */
async function adminPremium(req, res, adminUid) {
  const col = fs.collection('premiumAdmin')
  try {
    if (req.method === 'GET') {
      const snap = await col.orderBy('concedido', 'desc').limit(200).get()
      return res.json({ lista: snap.docs.map((d) => ({ uid: d.id, ...d.data(), ativo: (d.data().ate ?? 0) > Date.now() })) })
    }
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    let user
    try { user = await getAuth().getUserByEmail(email) }
    catch { return res.status(404).json({ erro: 'Não achei uma conta com esse e-mail. A pessoa precisa entrar no app uma vez com ele.' }) }
    if (req.body?.acao === 'tirar') {
      await docPremium(user.uid).set({ adminAte: 0, atualizado: Date.now() }, { merge: true })
      await col.doc(user.uid).delete()
      return res.json({ ok: true })
    }
    const dias = req.body?.dias == null ? null : Math.max(1, Math.min(3650, Number(req.body.dias) || 0))
    const ref = docPremium(user.uid)
    const atual = (await ref.get()).data()
    const base = Math.max(Date.now(), atual?.adminAte ?? 0)
    const ate = dias == null ? SEM_PRAZO : base + dias * 86400000 // soma ao que já tinha
    await ref.set({ adminAte: ate, concedidoPor: adminUid, atualizado: Date.now() }, { merge: true })
    await col.doc(user.uid).set({ email: user.email, nome: user.displayName ?? null, ate, semPrazo: dias == null, concedido: Date.now() })
    return res.json({ ok: true, ate })
  } catch (e) {
    console.error('admin premium', e)
    return res.status(500).json({ erro: 'Erro ao atualizar o Premium.' })
  }
}

/* ---------- Admin: números do app ---------- */
async function adminStats(res) {
  try {
    const users = []
    let page
    do {
      page = await getAuth().listUsers(1000, page?.pageToken)
      for (const u of page.users) users.push({
        uid: u.uid, email: u.email ?? null, nome: u.displayName ?? null,
        provedor: u.providerData[0]?.providerId ?? (u.email ? 'password' : 'anônimo'),
        criado: Date.parse(u.metadata.creationTime) || 0,
        ultimoAcesso: Date.parse(u.metadata.lastRefreshTime ?? u.metadata.lastSignInTime ?? '') || 0,
      })
    } while (page.pageToken && users.length < 20000)

    const snap = await fs.collectionGroup('sessions').select('json', 'deleted').get()
    const sessoes = []
    for (const d of snap.docs) {
      const x = d.data()
      if (x.deleted || !x.json) continue
      try {
        const s = JSON.parse(x.json)
        if (s.finishedAt) sessoes.push({ uid: d.ref.parent.parent.id, finishedAt: s.finishedAt, forge: !!s.forge })
      } catch { /* registro inválido */ }
    }
    const perfis = new Map()
    const ms = await fs.collectionGroup('meta').select('json').get()
    for (const d of ms.docs) {
      if (d.id !== 'profile') continue
      try { const v = JSON.parse(d.data().json)?.value; if (v) perfis.set(d.ref.parent.parent.id, v) } catch { /* inválido */ }
    }
    const extras = {
      ranking: (await fs.collection('ranking').count().get()).data().count,
      cortesias: (await fs.collection('premiumAdmin').count().get()).data().count,
      ia30: (await fs.collection('iaUso').where('at', '>=', Date.now() - 30 * 86400000).count().get()).data().count,
    }
    res.set('Cache-Control', 'no-store')
    return res.json({ ...resumir({ users, sessoes, perfis }), ...extras, geradoEm: Date.now() })
  } catch (e) {
    console.error('admin stats', e)
    return res.status(500).json({ erro: 'Não consegui montar o resumo.' })
  }
}
