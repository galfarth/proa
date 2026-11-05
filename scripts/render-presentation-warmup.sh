#!/usr/bin/env bash

# Keep the PROA Render Free API warm during a presentation.
# Usage: ./scripts/render-presentation-warmup.sh [hours]

set -euo pipefail

readonly READY_URL="https://proa-api-8i3c.onrender.com/api/v1/ready"
readonly INTERVAL_SECONDS=300
readonly MAX_HOURS=8

hours="${1:-4}"
if [[ ! "$hours" =~ ^[1-8]$ ]]; then
  echo "Uso: $0 [horas entre 1 e ${MAX_HOURS}]" >&2
  exit 2
fi

if ! command -v curl >/dev/null 2>&1 || ! command -v caffeinate >/dev/null 2>&1; then
  echo "Este script requer macOS (caffeinate) e curl." >&2
  exit 2
fi

duration_seconds=$((hours * 3600))
deadline=$(( $(date +%s) + duration_seconds ))
caffeinate -dimsu -t "$duration_seconds" &
caffeinate_pid=$!

cleanup() {
  kill "$caffeinate_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Aquecendo a API PROA por até ${hours}h. Mantenha este terminal e o Mac ligados à internet."
echo "Endpoint: $READY_URL"

while (( $(date +%s) < deadline )); do
  started_at=$(date '+%H:%M:%S')
  result=$(curl --silent --show-error --connect-timeout 15 --max-time 180 \
    --output /dev/null --write-out '%{http_code} %{time_total}' "$READY_URL" 2>/dev/null || true)
  http_code=${result%% *}
  latency=${result#* }

  if [[ "$http_code" == "200" ]]; then
    echo "[$started_at] API pronta (HTTP 200, ${latency}s). Próxima verificação em 5 min."
  else
    echo "[$started_at] API ainda indisponível (HTTP ${http_code:-sem resposta}); nova tentativa em 1 min." >&2
    sleep 60
    continue
  fi

  remaining=$(( deadline - $(date +%s) ))
  (( remaining > INTERVAL_SECONDS )) || break
  sleep "$INTERVAL_SECONDS"
done

echo "Aquecimento encerrado. Após 15 min sem tráfego, o serviço Free pode voltar a suspender."
