#!/usr/bin/env bash
# Fails if any PDF, or anything under /private, is tracked by git.
# Used by CI and by the optional pre-commit hook (.githooks/pre-commit).
#   tools/guard_no_pdf.sh            check everything tracked (CI)
#   tools/guard_no_pdf.sh --staged   check what is about to be committed
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

if [[ "${1:-}" == "--staged" ]]; then
  list() { git diff --cached --name-only --diff-filter=ACMR -z; }
  show() { git show ":$1" 2>/dev/null; }
else
  list() { git ls-files -z; }
  show() { cat -- "$1" 2>/dev/null; }
fi

bad=0
while IFS= read -r -d '' f; do
  shopt -s nocasematch
  if [[ "$f" == *.pdf ]]; then
    echo "ERROR: PDF is tracked: $f"; bad=1
  elif [[ "$f" == private/* ]]; then
    echo "ERROR: file under /private is tracked: $f"; bad=1
  elif [[ "$(show "$f" | head -c 5 | tr -d '\0')" == "%PDF-" ]]; then
    # A PDF renamed to another extension is still a PDF.
    echo "ERROR: file has a PDF header: $f"; bad=1
  fi
  shopt -u nocasematch
done < <(list)

if ! grep -qxF '/private/' .gitignore; then
  echo "ERROR: .gitignore no longer ignores /private/"; bad=1
fi

if [[ $bad -ne 0 ]]; then
  echo "PDF guard failed. Remove the file from git (git rm --cached <file>)."
  echo "If it was already pushed, it is in history: rewrite history or delete the repo."
  exit 1
fi
echo "PDF guard: ok"
