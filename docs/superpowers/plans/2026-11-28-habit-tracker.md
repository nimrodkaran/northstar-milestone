# Habit Tracker Integration Implementation Plan

**Goal:** Add a dedicated Habit Tracker page (Today's check-in, 7-day editable matrix, 16-week consistency heatmap, streaks, and `habits.json` persistence) with a segmented top-bar switcher in the same app.

**Tech Stack:** Python 3.12 (`habits.py`, `habit_storage.py`, `controller.py`), GTK 3 + WebKit2 (`4.1`), HTML/CSS/JS.

---

### Task 1: Habit Domain Models, Streaks, Matrix & Heatmap (`goal_tracker/habits.py`)
- Write failing tests in `tests/test_habits.py` for habit CRUD, daily & weekday streak calculations, 7-day rolling matrix, and 16-week heatmap intensity levels.
- Implement `Habit`, `HabitState`, `compute_habit_streaks`, and `compute_habits_dashboard`.
- Verify tests pass.

### Task 2: Atomic Habit Storage (`goal_tracker/habit_storage.py`)
- Add storage round-trip and corrupt-JSON recovery tests in `tests/test_habits.py`.
- Implement `HabitStorage` mirroring `GoalStorage` atomic write + backup behavior.

### Task 3: Controller Bridge Integration (`goal_tracker/controller.py`)
- Add `habit_storage` to `GoalController` and handle `habit_add`, `habit_update`, `habit_delete`, `habit_toggle`, and include `habits` dashboard data in `to_web_payload()`.
- Add bridge integration tests in `tests/test_ui_headless.py`.

### Task 4: Segmented Header & Habit Tracker Frontend (`goal_tracker/web/*`)
- Update `index.html`, `app.css`, and `app.js` with the top-bar segmented switcher (`Countdown | Habits`), Today's check-in list, clickable 7-day matrix, 16-week heatmap with hover tooltip, inline Add Habit form, Edit Habit modal, and subtle check-off Web Audio chime.
- Verify `node --check`, `py_compile`, and `python3 -m unittest discover -s tests -v`, commit, and relaunch desktop app.
