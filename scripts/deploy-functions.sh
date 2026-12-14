#!/usr/bin/env bash
# Publica as funções do FORGE (Cloud Functions 2ª geração, São Paulo). Usado no Cloud Shell e no GitHub Actions.
set -eu
P=forge-fitness-cdd01; R=southamerica-east1
RT=forge-api@$P.iam.gserviceaccount.com
BUILD=projects/$P/serviceAccounts/forge-build@$P.iam.gserviceaccount.com
DIR=$(cd "$(dirname "$0")/../functions" && pwd)
# IDs dos blocos premiados aceitos (vazio = qualquer bloco do app)
UNITS=${ADMOB_REWARDED_UNITS:-7165603058}
common=(--gen2 --project=$P --region=$R --runtime=nodejs22 --source="$DIR" --trigger-http --allow-unauthenticated
  --service-account=$RT --build-service-account=$BUILD --memory=256Mi --max-instances=5 --quiet)
gcloud functions deploy admobSsv "${common[@]}" --entry-point=admobSsv --timeout=30s \
  --set-env-vars="ADMOB_REWARDED_UNITS=${UNITS}"
# Segredos do Mercado Pago (mude para 1 depois de criá-los no Secret Manager)
MP_TOKEN=${MP_TOKEN:-0}; MP_WEBHOOK=${MP_WEBHOOK:-0}
MP_SECRETS="ANTHROPIC_API_KEY=anthropic-api-key:latest"; WH_SECRETS=""
[ "$MP_TOKEN" = 1 ] && MP_SECRETS="$MP_SECRETS,MP_ACCESS_TOKEN=mercadopago-token:latest" && WH_SECRETS="MP_ACCESS_TOKEN=mercadopago-token:latest"
[ "$MP_WEBHOOK" = 1 ] && WH_SECRETS="${WH_SECRETS:+$WH_SECRETS,}MP_WEBHOOK_SECRET=mercadopago-webhook:latest"
gcloud functions deploy forgeIa "${common[@]}" --entry-point=forgeIa --timeout=120s \
  --set-env-vars="MODELO=claude-haiku-5-5,ADMIN_EMAILS=${ADMIN_EMAILS:-cardosogabrielr@gmail.com},PRECO_MENSAL=14.90,PRECO_ANUAL=119.90" --set-secrets="$MP_SECRETS"
gcloud functions deploy mpWebhook "${common[@]}" --entry-point=mpWebhook --timeout=30s \
  ${WH_SECRETS:+--set-secrets="$WH_SECRETS"}
echo "URLs:"; for f in admobSsv forgeIa mpWebhook; do echo "https://$R-$P.cloudfunctions.net/$f"; done
