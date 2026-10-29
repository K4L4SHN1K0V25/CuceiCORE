#!/usr/bin/env bash
# Lo corre el job `merge-dev` del CI cuando josh o andy pasan las pruebas:
#   1. Fusiona el commit probado ($GITHUB_SHA) en dev.
#      Si choca, abre (una sola vez) un PR rama → dev para resolverlo con el
#      botón "Resolve conflicts" de GitHub, y sale con error (dev no cambia).
#   2. Trae dev a josh y a andy, para que nadie trabaje sobre código viejo.
#      Si alguna choca o alguien subió algo mientras tanto, se salta: su
#      próximo push vuelve a pasar por aquí.
# Variables: BRANCH (rama que disparó el CI), GITHUB_SHA, GH_TOKEN (para gh).
# Se ejecuta con dev ya en checkout y todo el historial (fetch-depth: 0).
set -euo pipefail

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if ! git merge --no-edit -m "Fusionar $BRANCH en dev (CI en verde)" "$GITHUB_SHA"; then
  git merge --abort
  echo "::error::$BRANCH choca con dev; se abre un PR para resolverlo."
  if [ -z "$(gh pr list --head "$BRANCH" --base dev --state open --json number --jq '.[].number')" ]; then
    gh pr create --head "$BRANCH" --base dev \
      --title "Conflicto: $BRANCH → dev" \
      --body "El CI de \`$BRANCH\` pasó, pero no se pudo fusionar solo a \`dev\` porque cambia las mismas líneas que otro commit.

Resuélvelo con **Resolve conflicts** (aquí abajo) y luego **Merge pull request**."
  fi
  exit 1
fi
git push origin dev

for b in josh andy; do
  git checkout -q -B "$b" "origin/$b"
  if git merge --no-edit -m "Traer dev a $b" dev; then
    git push origin "$b" || echo "::warning::$b cambió mientras tanto; se sincroniza en su próximo push."
  else
    git merge --abort
    echo "::warning::$b choca con dev; se sincroniza cuando se resuelva."
  fi
done
