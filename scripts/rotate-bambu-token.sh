#!/usr/bin/env bash
# Rotate the Bambu Cloud access token EL-ement Statistics uses.
#
# Bambu access tokens last 90 days and ShapePilot does not refresh them, so
# when Admin -> EL-ement Statistics says "Bambu rejected the access token",
# run this, then press Verify connection on that page.
#
# It logs in with the code Bambu emails (no password: Bambu demands the code
# for every login anyway), writes the token straight into Key Vault through a
# private temp file, and never prints it. The app reads the secret through a
# versionless Key Vault reference, so the references are refreshed and the
# app restarted at the end.
#
# Needs: az (signed in to the ShapePilot subscription), curl, jq.
set -euo pipefail

VAULT=kv-shapepilot-prod
SECRET=SHAPEPILOT-BAMBU-ACCESS-TOKEN
RESOURCE_GROUP=rg-personal-apps-prod
WEBAPP=app-shapepilot-prod-lwxhu7jxlrbtu
API=https://api.bambulab.com

umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

read -rp "Bambu account email: " email
jq -n --arg email "$email" '{email: $email, type: "codeLogin"}' \
  | curl -fsS -X POST "$API/v1/user-service/user/sendemail/code" \
      -H 'Content-Type: application/json' --data @- >/dev/null
echo "Bambu has emailed a login code to $email."
read -rp "Code from the email: " code

jq -n --arg account "$email" --arg code "$code" '{account: $account, code: $code}' \
  | curl -fsS -X POST "$API/v1/user-service/user/login" \
      -H 'Content-Type: application/json' --data @- >"$work/login.json"

if ! jq -e '.accessToken | type == "string" and length > 0' "$work/login.json" >/dev/null; then
  echo "Bambu returned no access token (loginType: $(jq -r '.loginType // "none"' "$work/login.json"))." >&2
  exit 1
fi
# No trailing newline: the server refuses a token with whitespace in it.
jq -j '.accessToken' "$work/login.json" >"$work/token"
days=$(jq -r 'if .expiresIn then (.expiresIn / 86400 | floor | tostring) else "unknown" end' "$work/login.json")

az keyvault secret set --vault-name "$VAULT" --name "$SECRET" --file "$work/token" --output none
echo "Stored a new token in $VAULT/$SECRET (Bambu says it lasts $days days)."

subscription=$(az account show --query id -o tsv)
az rest --method post --output none --uri \
  "https://management.azure.com/subscriptions/$subscription/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Web/sites/$WEBAPP/config/configreferences/appsettings/refresh?api-version=2022-03-01"
az webapp restart --resource-group "$RESOURCE_GROUP" --name "$WEBAPP" --output none
echo "Restarted $WEBAPP. Give it a minute, then press Verify connection in Admin -> EL-ement Statistics."
