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
gcloud functions deploy forgeIa "${common[@]}" --entry-point=forgeIa --timeout=120s \
  --set-env-vars="MODELO=claude-haiku-5-5,ADMIN_EMAILS=${ADMIN_EMAILS:-cardosogabrielr@gmail.com}" --set-secrets="ANTHROPIC_API_KEY=anthropic-api-key:latest"
echo "URLs:"; for f in admobSsv forgeIa; do echo "https://$R-$P.cloudfunctions.net/$f"; done
