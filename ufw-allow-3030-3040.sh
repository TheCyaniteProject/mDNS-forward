#!/usr/bin/env sh
set -eu

if [ "$(id -u)" -ne 0 ]; then
  echo "This script must be run as root: sudo ./ufw-allow-3030-3040.sh" >&2
  exit 1
fi

if ! command -v ufw >/dev/null 2>&1; then
  echo "ufw is not installed or not available on PATH." >&2
  exit 1
fi

ufw allow 3030:3040/tcp
ufw status numbered