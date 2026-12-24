#!/usr/bin/env bash
set -euo pipefail

# One-command build, sign, deploy & launch script for Quiet Cinema on Samsung Tizen TV
RAW_HOST="${1:-10.0.0.3}"
if [[ "${RAW_HOST}" == *:* ]]; then
    TV_IP="${RAW_HOST%%:*}"
    TV_PORT="${RAW_HOST##*:}"
else
    TV_IP="${RAW_HOST}"
    TV_PORT="${2:-26101}"
fi
TARGET="${TV_IP}:${TV_PORT}"
APP_ID="qyewUk8LBl.MyProject"
SIGN_PROFILE="${SIGN_PROFILE:-cleanframe}"

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="${ROOT_DIR}/MyProject"
WGT_PATH="${PROJECT_DIR}/Debug/MyProject.wgt"
REMOTE_DIR="/home/owner/share/tmp/sdk_tools"
REMOTE_WGT="${REMOTE_DIR}/MyProject.wgt"

SDK_TOOLS="${HOME}/.tizen-extension-platform/server/sdktools/data/tools"
TZ_BIN="${SDK_TOOLS}/tizen-core/tz"
SDB_BIN="${SDK_TOOLS}/sdb"

echo "==> [1/4] Building & signing Quiet Cinema (profile: ${SIGN_PROFILE})..."
rm -f "${WGT_PATH}"
"${TZ_BIN}" build "${PROJECT_DIR}"
"${TZ_BIN}" pack -s "${SIGN_PROFILE}" "${PROJECT_DIR}"

if [[ ! -f "${WGT_PATH}" ]]; then
    echo "ERROR: Expected package missing at ${WGT_PATH}" >&2
    exit 1
fi
if [[ "${PROJECT_DIR}/js/main.js" -nt "${WGT_PATH}" || "${PROJECT_DIR}/js/apps.js" -nt "${WGT_PATH}" || "${PROJECT_DIR}/config.xml" -nt "${WGT_PATH}" ]]; then
    echo "ERROR: ${WGT_PATH} is older than source files; aborting deploy." >&2
    exit 1
fi

echo "==> [2/4] Connecting SDB to ${TARGET}..."
CONNECT_OUT="$("${SDB_BIN}" connect "${TARGET}" 2>&1)"
echo "${CONNECT_OUT}"
if [[ "${CONNECT_OUT}" != *"connected to"* && "${CONNECT_OUT}" != *"already connected"* ]]; then
    echo "ERROR: Failed to connect SDB to ${TARGET}" >&2
    exit 1
fi

echo "==> [3/4] Pushing & installing ${WGT_PATH}..."
"${SDB_BIN}" -s "${TARGET}" shell 0 was_kill "${APP_ID}" >/dev/null 2>&1 || true

PUSH_OUT="$("${SDB_BIN}" -s "${TARGET}" push "${WGT_PATH}" "${REMOTE_WGT}" 2>&1)"
echo "${PUSH_OUT}"
if [[ "${PUSH_OUT}" == *"error"* || "${PUSH_OUT}" == *"failed"* ]]; then
    echo "ERROR: Failed to push ${WGT_PATH} to ${REMOTE_WGT}" >&2
    exit 1
fi

INSTALL_OUT="$("${SDB_BIN}" -s "${TARGET}" shell 0 vd_appinstall "${APP_ID}" "${REMOTE_WGT}" 2>&1)"
echo "${INSTALL_OUT}"
if [[ "${INSTALL_OUT}" != *"install completed"* ]]; then
    echo "ERROR: TV install did not complete cleanly." >&2
    exit 1
fi

# Best-effort cleanup of temp .wgt on TV (not all sdbd builds expose rmfile)
"${SDB_BIN}" -s "${TARGET}" shell 0 rmfile "${REMOTE_WGT}" >/dev/null 2>&1 || true

echo "==> [4/4] Launching Quiet Cinema on ${TARGET}..."
LAUNCH_OUT="$("${SDB_BIN}" -s "${TARGET}" shell 0 was_execute "${APP_ID}" 2>&1)"
echo "${LAUNCH_OUT}"
if [[ "${LAUNCH_OUT}" != *"launched"* && "${LAUNCH_OUT}" != *"resumed"* && "${LAUNCH_OUT}" != *"successfully"* ]]; then
    echo "ERROR: TV failed to launch ${APP_ID}." >&2
    exit 1
fi

echo "==> Done! Quiet Cinema is live on ${TV_IP}."
