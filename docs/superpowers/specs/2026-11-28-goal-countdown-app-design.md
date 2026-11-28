# Goal Countdown Desktop App — Design Spec

**Date:** 2026-11-28  
**Project Directory:** `/home/nimrod/.gemini/antigravity/scratch/goal-countdown-app`

## 1. Goal & Scope
A lightweight native Linux desktop application that tracks progress toward a financial goal (defaulting to **$1,000,000** by **September 1, 2027**, editable at any time). It displays a live countdown timer, progress bar, pace metrics (`$/day`, `$/week`, `$/month` needed), and an income/update log so the user can add to or adjust the amount made so far.

## 2. Tech Stack & Architecture
- **Language / Runtime:** Python 3.12 (system Python, zero third-party pip packages required).
- **GUI Framework:** GTK 3 via `gi.repository.Gtk` and `GLib` with custom dark-mode CSS (`Gtk.CssProvider`).
- **Persistence:** Atomic local JSON file stored at `~/.local/share/goal-countdown-app/data.json` (configurable via `GOAL_APP_DATA_PATH` env var or CLI/constructor argument for testing).

### Module Boundaries
1. `goal_tracker/models.py` — Pure data structures (`IncomeEntry`, `GoalState`, `CountdownSnapshot`, `ProgressMetrics`) and deterministic calculation/parsing helpers:
   - Parse currency strings (e.g. `"$25,000.50"`, `"1000000"`, `"1,000,000"`) into `float`, rejecting non-numeric, NaN/inf, or invalid values.
   - Parse target date (`YYYY-MM-DD`) and compute exact remaining time (`days`, `hours`, `minutes`, `seconds`, `total_seconds`, `is_expired`, human-readable months/days summary) using timezone-aware local datetimes.
   - Compute progress percentage (unclamped and 0–100 clamped for progress bar), remaining amount (`max(0.0, target - current_total)`), and required pace (`per_day`, `per_week`, `per_month`) without division-by-zero when deadline is reached or goal is already met.
   - Manage income entries: `add_entry(amount, note, timestamp)`, `set_total(new_total, note, timestamp)` (records an adjustment delta entry so history stays consistent and auditable), and `delete_entry(entry_id)`.
2. `goal_tracker/storage.py` — Load/save `GoalState` safely using temp-file write + `os.replace`, auto-creating parent directories, and gracefully handling corrupt JSON by backing up the corrupt file and returning defaults.
3. `goal_tracker/style.css` — Dark-mode stylesheet (`#0b0f17` background, `#131a26` cards, `#1f2937` borders, `#10b981` emerald accents, monospace tabular numerals for countdown and currency metrics).
4. `goal_tracker/ui.py` — GTK 3 `GoalCountdownWindow` & `GoalApplication`:
   - Header with goal title, target summary, and **Edit Goal** button opening a modal dialog (Goal Name, Target Amount, Target Date `YYYY-MM-DD`).
   - Hero Countdown card updating every 1 second via `GLib.timeout_add_seconds(1, ...)`.
   - Progress & Pace card (`$Made / $Target`, percentage, `Gtk.ProgressBar`, `$Left`, `$/day`, `$/week`, `$/month`).
   - Quick Update panel with Amount input, optional Note input, **+ Add Income** primary button, and **Set Total** secondary button + inline validation feedback banner.
   - Scrollable History Log showing newest entries first with timestamp, note, signed delta amount, and delete button.
5. `main.py` — Entry point launching `GoalApplication`.
6. `install_desktop.sh` — Installs a `.desktop` launcher into `~/.local/share/applications/goal-countdown-app.desktop` and executable wrapper so it can be launched from the desktop app menu.

## 3. Error Handling & Edge Cases
- Invalid currency or date input shows an inline error message in the UI without crashing or overwriting saved data.
- `target_amount <= 0` is rejected with a clear validation error.
- Adding `<= 0` income via `+ Add Income` is rejected; `Set Total` accepts `>= 0`.
- When target date is in the past, countdown clamps at `00 : 00 : 00 : 00` with status `"Deadline reached"`.
- When `current_total >= target_amount`, remaining amount is `$0`, required pace shows `$0/day`, and status celebrates `"Target reached!"`.
