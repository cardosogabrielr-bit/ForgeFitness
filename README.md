# FORGE — Montador de Treinos

App e web app de treino: monte fichas, registre a execução e acompanhe a evolução.

**App online:** https://cardosogabrielr-bit.github.io/ForgeFitness/

[![Build e deploy](../../actions/workflows/deploy.yml/badge.svg)](../../actions/workflows/deploy.yml)

App de treino com **um único código** para três plataformas:

| Plataforma | Como roda |
|---|---|
| iPhone | PWA (web app instalado pela tela de início do Safari) |
| Android / Play Store | APK/AAB nativo via Capacitor |
| PC | Mesmo app no navegador, com layout de desktop (menu lateral, editor em 2 colunas) |

## Recursos da v1
- **Biblioteca de exercícios** — 75 exercícios em PT-BR por grupo muscular e equipamento, busca sem acento, exercícios personalizados
- **Montador de fichas** — fichas com treinos A/B/C…, séries, reps (aceita faixa "8-12"), carga, pausa, observações, reordenar, duplicar treino, ficha ativa
- **Registro de execução** — cargas pré-preenchidas com a última vez, check por série, timer de descanso automático (com bipe e vibração no Android), séries/exercícios extras
- **Histórico e progresso** — volume semanal, recorde e 1RM estimado (Epley) por exercício, sequência de semanas, backup JSON (exportar/importar)

## Perfil, onboarding e gamificação
- **Onboarding** (`/bem-vindo`): aparece na primeira abertura e pergunta nome, dados corporais, objetivo, experiência, rotina, local, equipamento e limitações. As respostas vão para o perfil.
- **Perfil** (`/perfil`): dados pessoais, registro de peso e medidas (peso, gordura, cintura, quadril, peito, braço, coxa) com gráfico, IMC, meta de peso, preferências de treino, chave de IA e backup.
- **Evolução** (`/evolucao`): calendário de visitas (a cor mais forte indica mais volume), meta semanal, sequência de semanas batendo a meta, nível e XP (de Ferro a Lenda) e 17 conquistas. Tudo é calculado a partir do histórico, sem nada salvo à parte (`src/gamification.ts`).
- **Recompensa**: ao finalizar um treino, o app mostra o XP ganho, os recordes batidos, as conquistas desbloqueadas e quando o usuário sobe de nível.

## Máquinas
Na aba **Exercícios → Máquinas**, há 37 máquinas populares (`src/data/maquinas.ts`): pernas, glúteos, peito, costas, ombros, braços, core, multiestação e cardio. Cada uma tem:
- **Tipo de carga:** placas, anilhas, cabo, assistida, guiada ou cardio, com dica de como registrar o peso.
- **Ajustes:** banco, encosto, rolo, altura da polia, posição dos pés…
- **Movimentos comuns:** ligados aos exercícios da biblioteca quando existem (`ids`).

Com isso o usuário pode:
- **Salvar os seus ajustes** num exercício da biblioteca. Eles aparecem no treino em "⚙️ Ajustes e execução".
- **Criar um exercício personalizado por máquina:** escolhe a máquina e o movimento (ou dá um nome livre). O grupo muscular e o equipamento vêm preenchidos, e dá para informar marca, modelo e ajustes.
- **Marcar ☆ as máquinas da academia** (também em Perfil → Máquinas da minha academia). A IA recebe essa lista e só sugere máquinas que existem lá.

Para incluir uma máquina, adicione um item em `MACHINES`. Os `ids` dos movimentos precisam existir no seed ou no catálogo.

## Máquina ocupada? Trocar
No treino guiado ("🔄 Máquina ocupada? Trocar") e na visão em lista (🔄), o app sugere até 6 alternativas (`src/swap.ts`):
- Mesmo grupo muscular, priorizando a **mesma família de movimento** (agachamento, dobradiça, remada, puxada, supino, rosca…), o mesmo tipo de equipamento, tiers altos e exercícios que você já fez.
- Só o que existe na sua academia (passeio ou máquinas marcadas), com opção de ver o resto. **A máquina ocupada nunca é sugerida** (exceto nos cabos, que têm várias estações).
- As séries já feitas ficam no exercício original e as restantes vão para o novo. Dá para "trocar também na ficha" para os próximos treinos.

## Passeio pela academia
Em `/academia/passeio` (`src/pages/GymTour.tsx`), o aluno anda pela academia e marca o que existe, uma área por tela: pesos livres e racks → cabos e polias → pernas e glúteos → peito, costas e ombros → braços e core → cardio.
- Botões grandes para tocar, mais "Marcar todos", "Limpar" e "Nenhum aqui". Os halteres perguntam até quantos kg vão.
- O resumo deduz o **equipamento disponível** (`equipmentFromGym`) e salva no perfil: máquinas, pesos livres, halter máximo e nome da academia.
- A IA recebe tudo isso. O guia mestre proíbe sugerir o que não existe e cargas de halter acima do máximo.
- Entradas: fim do onboarding ("Mapear minha academia primeiro"), Perfil e o banner da aba Máquinas.

## Treino guiado
"Executar" (no destaque **Próximo treino** da tela inicial) e "Iniciar treino" abrem o treino guiado (`/treino/:id`, `src/pages/GuidedRun.tsx`). Ele tem o visual do FORGE, mas sem cronômetro obrigatório, sem penalidade e com XP normal.
- **Um exercício por vez:** série atual em destaque (peso × repetições com botões de + e −) e a tabela com todas as séries do exercício.
- **Observações:** a da ficha (escrita pelo personal ou pela IA), mais as dicas, os ajustes da máquina e o vídeo.
- **Executado:** marca a série e inicia o descanso no anel, com pausar, +15s e pular. Ao concluir todas as séries, avança sozinho para o próximo exercício.
- **Sugestão de carga (dupla progressão):** se na última vez todas as séries chegaram ao topo da faixa, sugere +2,5 kg (ou +2 kg em halteres) e aplica com um toque.
- **Também:** pontos para navegar entre os exercícios, botão "Lista" para a visão completa e tela sempre ligada.

## Modo FORGE 🔥
Na tela inicial, cada treino tem o botão **🔥 FORGE**, que abre o treino guiado por tempo e com gamificação (`src/forge/`).

- **Configuração:** tempo de execução por série (30s a 1min30), grace para registrar (10 a 45s), descanso (o da ficha ou fixo), contagem 3-2-1, beeps e narração por voz. A última configuração fica salva.
- **Ciclo de cada série:** PREPARE (3-2-1) → **FORJA** (cronômetro da série) → **REGISTRE** (grace para peso × repetições, com botões de + e −) → **DESCANSO** → próxima série.
- **XP:** série registrada dentro do grace = **200 XP** (o dobro). Grace esgotado = 100 XP. Ao completar o treino inteiro, ganha **+40%** do XP das séries perfeitas.
- **Foco:** a tela fica ligada (Wake Lock). Sair do app por mais de 2s faz a série atual perder o dobro e corta 10% do bônus a cada saída. Por privacidade, o navegador não informa *qual* app foi aberto; qualquer saída conta.
- **Sons:** Web Audio com sessão de áudio "ambient" no iPhone, para tocar junto com a música. Narração pelo sintetizador de voz do aparelho, em pt-BR.
- **Conquistas FORGE:** Forjado, Foco de aço, Mestre da forja e Marreta.

**Tabela de XP:** treino concluído 1.000 · série 100 (FORGE 200) · 200 por tonelada · recorde 800 · bônus FORGE 40%. Um nível exige 6.000 XP mais 1.500 por nível.

## Guia mestre da IA
Toda chamada à IA leva o arquivo [`src/ia/guia-mestre.md`](src/ia/guia-mestre.md), que diz o que é o app, quais dados a IA recebe, que ações ela pode executar, as regras obrigatórias, os princípios de prescrição e as regras de segurança. Junto vai o contexto atual montado por [`src/ia/contexto.ts`](src/ia/contexto.ts): perfil, medidas, constância, histórico recente, ficha ativa e catálogo. Na tela da IA, o botão "Ver o que é enviado à IA" mostra o prompt completo.

Para mudar o comportamento da IA, edite o guia: é um Markdown comum e não exige mudar código.

## Anúncios
Um banner fixo fica **abaixo da barra de abas** no celular e no rodapé no PC. Ele some durante o treino e no onboarding, e quando não há nenhum ID configurado nenhum espaço é reservado. O código está em `src/ads.tsx`.

| Onde | Rede | Configuração |
|---|---|---|
| App Android | AdMob (`@capacitor-community/admob`) | **Já configurado.** ID do app `ca-app-pub-1853804616122123~2818494082` no `android/app/src/main/AndroidManifest.xml` e bloco de banner `ca-app-pub-1853804616122123/4447058495` em `src/ads.tsx` |
| Web/PWA | AdSense | Variáveis `ADSENSE_CLIENT` e `ADSENSE_SLOT` em **Settings → Secrets and variables → Actions → Variables**. Também é preciso um `ads.txt` na raiz do domínio |

**Modo de teste:** em `npm run dev` (ou com `VITE_ADS_TEST=1` no build) o app usa o bloco de teste oficial do Google. No navegador, abra o app com `?ads=teste` (ex.: `…/ForgeFitness/?ads=teste`) para ver o espaço do banner. No Android, o modo de teste usa o bloco de teste oficial do Google. Para desligar, use `?ads=off`. Nunca clique nos seus próprios anúncios reais: isso pode suspender a conta. Antes de instalar a versão de produção no seu celular, cadastre o aparelho como **dispositivo de teste** no AdMob (Configurações → Dispositivos de teste).

Há uma faixa de 8 px entre a barra de abas e o banner, como a AdMob recomenda para evitar cliques acidentais em anúncios colados em botões de navegação.

O app pede consentimento pelo UMP (AdMob) quando a lei exige. Na Play Store, marque "Contém anúncios" na ficha do app.

## Montar ficha com IA
Em **Fichas → ✨ Montar com IA**, o usuário escolhe o provedor, cola a própria chave de API e preenche o objetivo, o nível, os dias por semana, o tempo por treino, o equipamento e as limitações. A IA monta a ficha **usando só exercícios da biblioteca**: o app envia o catálogo com IDs e tiers, descarta qualquer ID que não exista e mostra uma prévia antes de salvar.

| Provedor | Modelo padrão (editável) | Onde gerar a chave |
|---|---|---|
| Claude (Anthropic) | `claude-sonnet-5-5` | console.anthropic.com |
| ChatGPT (OpenAI) | `gpt-5.6-terra` | platform.openai.com |
| Gemini (Google) | `gemini-3.8-flash` | aistudio.google.com |
| DeepSeek | `deepseek-flash` | platform.deepseek.com |

A chave fica salva só no aparelho (IndexedDB) e as chamadas saem direto do navegador para o provedor, sem servidor intermediário. Como cada usuário usa a própria chave, o uso é cobrado na conta dele no provedor. O código está em `src/ai.ts`.

## Stack
React 19 + TypeScript + Vite · Dexie (IndexedDB, offline) · Recharts · vite-plugin-pwa · Capacitor 9

Todos os registros têm `id` (UUID) e `updatedAt`, prontos para sincronização na nuvem quando o app for aberto ao público.

## Rodar no PC
```bash
npm install          # Node 24+ (exigido pelo Capacitor 9)
npm run dev        # http://localhost:5173
```

## Publicação (GitHub Pages)
A cada push na branch `main`, o GitHub Actions roda `npm run importar` e `npm run build` e publica o app em:
https://cardosogabrielr-bit.github.io/ForgeFitness/

Configuração única no repositório: **Settings → Pages → Source: GitHub Actions**.

Pull requests só passam pelo build, sem publicar nada.

## iPhone (PWA)
Abra o endereço do GitHub Pages no **Safari** → Compartilhar → **Adicionar à Tela de Início**.

Funciona offline depois do primeiro acesso.

## Android (Play Store)
Requer **Node 24+**, Android Studio e JDK 21.
```bash
npm run build
npx cap sync android     # sempre depois de cada build (a pasta android/ já está no repositório)
npx cap open android     # abre no Android Studio
```
No Android Studio: **Build → Generate Signed App Bundle**. Guarde a keystore (`.jks`) fora do repositório; o `.gitignore` já ignora esse arquivo. Se a keystore for perdida, não dá mais para publicar atualizações na Play Store.

O resultado é o `.aab` que vai para o Play Console.
Ícone nativo: `npx @capacitor/assets generate` (coloque um `assets/icon.png` 1024×1024 antes).

## Banco de exercícios (planilha)
O catálogo vem da planilha **Banco de Dados de Exercícios - App Fitness** (Google Sheets).
1. Na planilha: Arquivo → Fazer download → CSV, uma vez em cada aba:
   - aba `Exercicios` → salve como `data/exercicios.csv`
   - aba `Videos_Fontes` → salve como `data/videos.csv`
2. Rode `npm run importar`. Ele gera o arquivo `src/data/catalogo.json` e mostra um aviso se encontrar grupo muscular inválido, ID repetido ou vídeo que não existe na aba de vídeos.
3. Rode `npm run build`. Ao abrir, o app sincroniza o catálogo sozinho e mantém as anotações pessoais de cada exercício.

Quando a planilha passa a cobrir um grupo muscular, os exercícios básicos desse grupo somem da biblioteca, exceto os que já estão em alguma ficha.

## Login e sincronização (Firebase)
O login é **opcional**: sem conta, o app funciona offline só no aparelho. Com conta (Google ou e-mail e senha), os dados sincronizam em tempo real entre celular, PC e web.

- **Local-first:** o banco do aparelho (IndexedDB) continua sendo a fonte do app. Ganchos do Dexie enviam cada mudança e listeners do Firestore aplicam as mudanças vindas de outros aparelhos (`src/cloud/sync.ts`).
- **Conflitos:** vale a versão mais recente (`updatedAt`). Exclusões viram "lápides" para propagar entre aparelhos. Na primeira vez que um aparelho entra numa conta, o perfil da nuvem tem prioridade sobre o local.
- **O que sincroniza:** perfil, medidas, fichas, treinos, exercícios personalizados e anotações. **A chave de IA nunca sai do aparelho.**
- **Estrutura:** `users/{uid}/{plans|sessions|exercises|bodyLogs|meta}/{id}` → `{ updatedAt, deleted, json }`.
- **Segurança:** `firestore.rules` garante que cada usuário só acessa os próprios dados.

**Projeto Firebase:** `forge-fitness-cdd01` (plano Spark, gratuito). A configuração do app Web já está em `src/cloud/config.ts`; esses valores são públicos por natureza (a proteção está nas regras). Variáveis `VITE_FIREBASE_*` no `.env` ou `FIREBASE_*` no GitHub Actions substituem esses valores, se você quiser apontar para outro projeto.

- **Login:** Google e e-mail/senha ativos; domínio autorizado `cardosogabrielr-bit.github.io`.
- **Firestore:** modo produção em `southamerica-east1` (São Paulo), com as regras de `firestore.rules` publicadas. Para mudar as regras, edite o arquivo e cole na aba **Regras** do console.

## Níveis (1 a 99, curva do RuneScape)
- XP total para o nível L: ⌊¼ · Σ_{n=1}^{L−1} ⌊n + 300·2^(n/7)⌋⌋ — nível 2 = 83 XP, 92 = 6.517.253 (metade do caminho), 99 = 13.034.431.
- Patentes: Ferro (1), Bronze (10), Prata (25), Ouro (40), Platina (55), Diamante (70), Lenda (85), Forjado (99). O XP continua somando depois do 99.

## Plano grátis: ficha com IA por vídeos (Android)
- **A 1ª ficha com IA é grátis** (sem vídeos). A partir dela começa um ciclo de 15 dias: a **próxima ficha** é liberada com **5 vídeos premiados** (sugestão: 1 a cada 3 dias; cada nova versão no mesmo ciclo: +2 vídeos; máx. 4 por ciclo). A Home do Android convida para o vídeo do dia nessa cadência.
- A confirmação de cada vídeo vai **direto do Google para o servidor** (verificação SSV do AdMob, assinada), então não dá para burlar pelo app.
- A ficha é gerada pelo **Claude Haiku 5.5** no servidor; a chave fica só no **Secret Manager** (`anthropic-api-key`). Se a IA falhar, os vídeos voltam.
- Servidor: `functions/` (Cloud Functions 2ª geração, São Paulo): `admobSsv` e `forgeIa` (`/estado`, `/ficha`). Deploy automático em `.github/workflows/functions.yml` (sem chave, via Workload Identity). Configuração inicial: `scripts/gcp-functions-setup.sh`.
- Estado por usuário em `users/{uid}/private/ia` (só leitura pelo app); uso da IA registrado em `iaUso`.
- Mais anúncios do plano grátis: banner no rodapé (também no treino guiado/lista; nunca no FORGE) e tela cheia ao concluir o treino (no máx. 1 a cada 3 h).
- **Nenhuma chave de IA fica no app.** Toda ficha é gerada pelo servidor. Contas liberadas (`ADMIN_EMAILS`, hoje o dono do app) geram sem vídeos; a versão web pessoal não mostra anúncios.

## Estatísticas de uso (Google Analytics)
- O app pede **consentimento** (LGPD) num aviso na primeira visita; dá para mudar no **Perfil**. Sem "Aceitar", o Analytics nem é carregado.
- Sinais de anúncios ficam negados (`ad_storage`, `ad_user_data`, `ad_personalization`).
- **Nunca são enviados:** treinos, cargas, medidas, dados de saúde ou a chave de IA. As rotas vão sem IDs (`/sessao/:id`).
- **Eventos:** `screen_view`, `tutorial_complete`, `login`/`sign_up` (método), `workout_start` e `workout_complete` (modo `guiado`/`forge`/`lista`), `ai_plan_generated` (provedor), `gym_tour_complete`, `exercise_swap`.
- Código em `src/cloud/analytics.ts`. Os relatórios ficam no console do Firebase → Analytics (ou na conta "FORGE" do Google Analytics).

**Android:** o login com e-mail e senha funciona no app. O "Continuar com Google" usa uma janela pop-up que não abre no app Android; para isso será preciso o plugin nativo `@capacitor-firebase/authentication` (próxima etapa).

## Dados entre aparelhos (backup)
Com login, a sincronização é automática. Sem login, ainda dá para levar os dados de um aparelho para outro com **Perfil → Exportar backup** e **Importar backup**.

## Estrutura
```
src/
  db.ts            modelo de dados, banco local, backup
  seed.ts          exercícios iniciais
  ui.tsx           ícones, modal, seletor de exercícios, timer de descanso
  pages/
    Home.tsx       tela Treinar (próximo treino sugerido, histórico recente)
    Plans.tsx      lista de fichas
    PlanEditor.tsx montador de fichas
    Session.tsx    execução do treino
    Library.tsx    biblioteca de exercícios
    Progress.tsx   gráficos, recordes e backup
```
