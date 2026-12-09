#!/usr/bin/env bash
# Permite que o GitHub Actions envie APKs de teste ao Firebase App Distribution. Rodar uma vez no Cloud Shell.
set -u
P=forge-fitness-cdd01
DEPLOY=github-deploy@$P.iam.gserviceaccount.com
gcloud services enable firebaseappdistribution.googleapis.com --project $P
gcloud projects add-iam-policy-binding $P --member="serviceAccount:$DEPLOY" --role=roles/firebaseappdistro.admin --condition=None -q >/dev/null && echo "ok appdistro admin"
echo "Apps Android do projeto:"
curl -s -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "x-goog-user-project: $P" \
  "https://firebase.googleapis.com/v1beta1/projects/$P/androidApps" | grep -E '"(appId|packageName)"'
echo FIM-APPDIST
