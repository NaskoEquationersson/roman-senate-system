#!/usr/bin/env bash
# Installs the Senate server as a systemd service that starts at boot, restarts on crash,
# and keeps the laptop awake (even with the lid closed) while the server runs.
# Usage:  bash deploy/install.sh        (optional: PORT=3000)
set -e
DIR="$(cd "$(dirname "$0")/.." && pwd)"; U="${SUDO_USER:-$USER}"; NODE="$(command -v node || true)"
[ -z "$NODE" ] && { echo "node not found in PATH"; exit 1; }
sudo tee /etc/systemd/system/yealmun-senate.service >/dev/null <<UNIT
[Unit]
Description=YEALMUN'26 Roman Senate server
After=network-online.target
Wants=network-online.target

[Service]
User=$U
WorkingDirectory=$DIR
Environment=PORT=${PORT:-3000}
ExecStart=/usr/bin/systemd-inhibit --what=sleep:idle:handle-lid-switch --who=yealmun-senate --why="Senate simulation is running" $NODE server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now yealmun-senate
echo; echo "Running. Logs: journalctl -u yealmun-senate -f"; echo "Admin password: journalctl -u yealmun-senate | grep 'Admin password'"
