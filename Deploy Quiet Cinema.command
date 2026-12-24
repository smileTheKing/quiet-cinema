#!/usr/bin/env bash
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "${SCRIPT_DIR}"

# Locate Node.js across standard macOS paths (nvm, Homebrew Apple Silicon/Intel, system)
NODE_BIN=""
if command -v node >/dev/null 2>&1; then
    NODE_BIN="$(command -v node)"
elif [[ -s "${HOME}/.nvm/nvm.sh" ]]; then
    # shellcheck disable=SC1090
    source "${HOME}/.nvm/nvm.sh" >/dev/null 2>&1 || true
    NODE_BIN="$(command -v node || true)"
fi

if [[ -z "${NODE_BIN}" ]]; then
    for candidate in \
        "/opt/homebrew/bin/node" \
        "/usr/local/bin/node" \
        "${HOME}/.nvm/versions/node/"*/bin/node; do
        if [[ -x "${candidate}" ]]; then
            NODE_BIN="${candidate}"
        fi
    done
fi

if [[ -z "${NODE_BIN}" ]]; then
    echo "ERROR: Node.js not found. Please install Node.js (v18+) and try again."
    read -r -p "Press Enter to close..."
    exit 1
fi

"${NODE_BIN}" "${SCRIPT_DIR}/home-deploy.js" "$@"
EXIT_CODE=$?

echo ""
read -r -p "Press Enter to close this window..."
exit "${EXIT_CODE}"
