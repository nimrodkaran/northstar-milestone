# Goal Countdown Desktop App

A lightweight dark-mode native Linux (GTK 3) desktop application to track a live countdown and monetary progress toward your target goal (defaulting to **$1,000,000 by September 1, 2027**).

## Features
- **Configurable Target & Deadline:** Click **Edit Target & Date** to set any goal name, dollar target, and date (`YYYY-MM-DD` or calendar picker).
- **Live Countdown Timer:** Second-by-second `DAYS / HOURS / MINUTES / SECONDS` display plus total remaining summary.
- **Progress & Required Pace:** Visual progress bar, completion percentage, remaining amount, and required `$/day`, `$/week`, and `$/month` pace.
- **Income & Total Tracking:** Use **+ Add Income** to log incremental earnings with optional notes, or **Set Total** to update your current total directly.
- **Persistent History Log:** Automatically saves locally to `~/.local/share/goal-countdown-app/data.json` with atomic writes and entry deletion.

## Run the App
```bash
python3 /home/nimrod/.gemini/antigravity/scratch/goal-countdown-app/main.py
```

## Install Desktop Menu Launcher
```bash
bash /home/nimrod/.gemini/antigravity/scratch/goal-countdown-app/install_desktop.sh
```

## Run Tests
```bash
python3 -m unittest discover -s tests -v
```
