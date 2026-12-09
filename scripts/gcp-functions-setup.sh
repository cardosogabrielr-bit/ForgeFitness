#!/usr/bin/env bash
# Prepara o Google Cloud para as funções do FORGE (rodar uma vez no Cloud Shell). Idempotente.
set -u
P=forge-fitness-cdd01
RT=forge-api@$P.iam.gserviceaccount.com       # conta que roda as funções
BUILD=forge-build@$P.iam.gserviceaccount.com  # conta que compila as funções
DEPLOY=github-deploy@$P.iam.gserviceaccount.com
gcloud config set project $P -q
echo "== APIs"; gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com logging.googleapis.com iamcredentials.googleapis.com --project $P
echo "== contas"
gcloud iam service-accounts describe $RT >/dev/null 2>&1 || gcloud iam service-accounts create forge-api --display-name="FORGE API (funções)"
gcloud iam service-accounts describe $BUILD >/dev/null 2>&1 || gcloud iam service-accounts create forge-build --display-name="FORGE build (funções)"
sleep 5
b() { gcloud projects add-iam-policy-binding $P --member="serviceAccount:$1" --role="$2" --condition=None -q >/dev/null && echo "ok $1 $2"; }
b $RT roles/datastore.user; b $RT roles/firebaseauth.viewer; b $RT roles/logging.logWriter
b $BUILD roles/cloudbuild.builds.builder; b $BUILD roles/logging.logWriter; b $BUILD roles/artifactregistry.writer; b $BUILD roles/storage.objectViewer
b $DEPLOY roles/cloudfunctions.developer; b $DEPLOY roles/run.admin
for SA in $RT $BUILD; do
  gcloud iam service-accounts add-iam-policy-binding $SA --member="serviceAccount:$DEPLOY" --role=roles/iam.serviceAccountUser -q >/dev/null && echo "ok deploy actAs $SA"
done
echo "== segredo"
gcloud secrets describe anthropic-api-key >/dev/null 2>&1 || gcloud secrets create anthropic-api-key --replication-policy=automatic
gcloud secrets add-iam-policy-binding anthropic-api-key --member="serviceAccount:$RT" --role=roles/secretmanager.secretAccessor -q >/dev/null && echo "ok segredo"
echo; echo "FIM-SETUP — agora cole a chave do Claude no segredo anthropic-api-key (Secret Manager → Nova versão)."
