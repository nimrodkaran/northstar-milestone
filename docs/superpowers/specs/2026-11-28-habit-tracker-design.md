# Habit Tracker Page — Design Spec

**Date:** 2026-11-28  
**Project Directory:** `/home/nimrod/.gemini/antigravity/scratch/goal-countdown-app`

## 1. Goal & UX Architecture
Integrate a dedicated **Habit Tracker** page into the Goal Countdown desktop app while keeping both pages clean, focused, and separate in data storage.

### Navigation
- Centered **Segmented Pill Switcher** in the shared top bar: **Countdown** | **Habits** (plus `Alt+1` / `Alt+2` keyboard shortcuts).
- Left header adapts contextually:
  - **Countdown:** Tier crest, goal title, tier XP bar.
  - **Habits:** Today's completion score badge (`X / Y`), `"Daily Habits"` title, and formatted local date.
- Right header preserves the **Audio On / Muted** toggle and switches the primary configure CTA between **Edit Goal** and **+ New Habit**.

## 2. Habit Tracker Page Layout (2-Column Symmetric HUD)
- **Left Column:**
  1. **Today's Check-In Card:** Completion percentage pill, progress bar, and tactile habit check-off rows showing habit name, category, cadence badge (`Daily` / `Weekdays`), active streak, best streak, and `Edit` / `Remove` actions.
  2. **7-Day Matrix Card:** Rolling 7-day grid (`6 days ago → Today`) across every habit; clicking any scheduled or past cell toggles completion for that date.
- **Right Column:**
  1. **Consistency Overview (3 KPIs):** Best Active Streak, 7-Day Completion Rate, and 30-Day Check-Ins.
  2. **16-Week Consistency Heatmap:** GitHub-style Monday–Sunday week columns with 5 intensity levels (`0..4`) and hover tooltip readouts.
  3. **Add Habit Form:** Inline form with Habit Name, Cadence (`Every Day` / `Weekdays`), optional Category tag, and **+ Add Habit** button, plus an **Edit Habit** modal.

## 3. Data Isolation & Performance
- **Persistence:** `~/.local/share/goal-countdown-app/habits.json` (overridable via `GOAL_APP_HABITS_PATH`) using atomic writes + corrupt-file backup, completely separate from `data.json`.
- **Streak Logic:** Weekday habits (`Mon–Fri`) skip weekends without breaking streaks; today's incomplete habit keeps the previous day's active streak alive until missed.
- **CPU / Memory:** Zero 60fps CSS animations, cached DOM rendering only on state changes, and subtle Web Audio tactile chimes on check-off and 100% day completion.
