#!/usr/bin/env bash
# Lance les 11 scenarios k6 l'un apres l'autre et garde un rapport par scenario (preuves des fiches).
# Prerequis : back lance (npm run dev:back) et base remplie (npm run db:seed -w apps/back).
set -u
cd "$(dirname "$0")"

out="results/$(date +%Y-%m-%d_%H%M)"
mkdir -p "$out"
failed=0

for script in scenarios/PERF-*.js; do
  id=$(basename "$script" .js)
  # --summary-export : resultats chiffres en JSON ; le .txt garde le resume lisible
  if k6 run --quiet --summary-export "$out/$id.json" "$script" > "$out/$id.txt" 2>&1; then
    echo "OK     $id"
  else
    echo "ECHEC  $id (voir perf/$out/$id.txt)"
    failed=1
  fi
done

echo "Rapports dans perf/$out"
exit $failed
