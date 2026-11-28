#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DESKTOP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
DESKTOP_FILE="$DESKTOP_DIR/goal-countdown-app.desktop"

chmod +x "$APP_DIR/main.py"
mkdir -p "$DESKTOP_DIR"

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=Goal Countdown
Comment=Track countdown and monetary progress toward your target goal
Exec=/usr/bin/python3 $APP_DIR/main.py
Path=$APP_DIR
Icon=accessories-clock
Terminal=false
Categories=Utility;
EOF

if command -v desktop-file-validate >/dev/null 2>&1; then
    desktop-file-validate "$DESKTOP_FILE"
fi

echo "Installed desktop launcher to: $DESKTOP_FILE"
