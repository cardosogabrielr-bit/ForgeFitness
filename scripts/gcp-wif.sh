#!/usr/bin/env bash
# Deploy sem chave GitHub Actions -> Firebase Hosting (Workload Identity Federation).
# Rodar uma vez no Cloud Shell do projeto. Idempotente.
set -u
P=forge-fitness-cdd01
REPO=cardosogabrielr-bit/ForgeFitness
PN=$(gcloud projects describe $P --format='value(projectNumber)')
SA=github-deploy@$P.iam.gserviceaccount.com
gcloud config set project $P -q
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com firebasehosting.googleapis.com cloudresourcemanager.googleapis.com --project $P
gcloud iam service-accounts describe $SA >/dev/null 2>&1 || gcloud iam service-accounts create github-deploy --display-name="Deploy FORGE (GitHub Actions)"
for R in roles/firebasehosting.admin roles/serviceusage.serviceUsageConsumer roles/run.viewer roles/serviceusage.apiKeysViewer; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role="$R" --condition=None -q >/dev/null && echo "ok $R"
done
gcloud iam workload-identity-pools describe github --location=global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers describe forge-repo --location=global --workload-identity-pool=github >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc forge-repo --location=global --workload-identity-pool=github \
    --display-name="Repo ForgeFitness" --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository=='$REPO'"
gcloud iam service-accounts add-iam-policy-binding $SA --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PN/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" -q >/dev/null && echo "ok wif-binding"
echo
echo "GCP_WIF_PROVIDER=projects/$PN/locations/global/workloadIdentityPools/github/providers/forge-repo"
echo "GCP_DEPLOY_SA=$SA"
echo FIM-WIF
