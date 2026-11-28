# Goal Countdown Desktop App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a native dark-mode GTK 3 Linux desktop application that tracks a live countdown and monetary progress toward a configurable target date and amount (defaulting to $1,000,000 by September 1, 2027).

**Architecture:** Clean separation between pure domain models/math (`goal_tracker/models.py`), atomic JSON storage (`goal_tracker/storage.py`), and the GTK 3 dark-mode dashboard (`goal_tracker/ui.py` + `goal_tracker/style.css`). All business logic and storage are covered by `unittest` tests, and UI instantiation is verified programmatically.

**Tech Stack:** Python 3.12, PyGObject (`Gtk 3.0`, `GLib`, `Gdk`), `unittest`, JSON file persistence.

---

### Task 1: Domain Models, Parsing & Countdown/Pace Math

**Files:**
- Create: `goal_tracker/__init__.py`
- Create: `goal_tracker/models.py`
- Test: `tests/test_models.py`

- [ ] **Step 1: Write failing tests in `tests/test_models.py`** covering `parse_currency`, `parse_target_date`, `compute_countdown`, `compute_progress`, `add_income`, `set_total`, and `delete_entry`.
- [ ] **Step 2: Run `python3 -m unittest tests/test_models.py -v`** and verify it fails (`ModuleNotFoundError`).
- [ ] **Step 3: Implement `goal_tracker/__init__.py` and `goal_tracker/models.py`**.
- [ ] **Step 4: Run `python3 -m unittest tests/test_models.py -v`** and verify all tests pass.
- [ ] **Step 5: Commit `goal_tracker/models.py` and `tests/test_models.py`**.

### Task 2: Atomic JSON Persistence

**Files:**
- Create: `goal_tracker/storage.py`
- Test: `tests/test_storage.py`

- [ ] **Step 1: Write failing tests in `tests/test_storage.py`** covering default initialization when file is missing, round-trip save/load of `GoalState` with entries, atomic overwrite without leaving temp files, and corrupt JSON backup/recovery.
- [ ] **Step 2: Run `python3 -m unittest tests/test_storage.py -v`** and verify it fails.
- [ ] **Step 3: Implement `goal_tracker/storage.py`**.
- [ ] **Step 4: Run `python3 -m unittest tests/test_storage.py -v`** and verify all tests pass.
- [ ] **Step 5: Commit `goal_tracker/storage.py` and `tests/test_storage.py`**.

### Task 3: Dark-Mode GTK 3 UI & Entry Point

**Files:**
- Create: `goal_tracker/style.css`
- Create: `goal_tracker/ui.py`
- Create: `main.py`
- Test: `tests/test_ui_headless.py`

- [ ] **Step 1: Implement `goal_tracker/style.css`, `goal_tracker/ui.py`, and `main.py`** with live 1-second timer, Edit Goal dialog (target date, target amount, title), Progress & Pace cards, Quick Update (`+ Add Income` and `Set Total`), and scrollable history log with delete.
- [ ] **Step 2: Write `tests/test_ui_headless.py`** to verify UI logic/wiring and GTK window construction (under `xvfb-run` if available, or controller/widget checks).
- [ ] **Step 3: Run full test suite (`python3 -m unittest discover -s tests -v`)** and verify all tests pass.
- [ ] **Step 4: Commit UI, CSS, `main.py`, and UI tests**.

### Task 4: Desktop Launcher & Documentation

**Files:**
- Create: `install_desktop.sh`
- Create: `README.md`

- [ ] **Step 1: Write `install_desktop.sh`** (creates executable launcher and `~/.local/share/applications/goal-countdown-app.desktop`) and `README.md`.
- [ ] **Step 2: Run `install_desktop.sh`** and verify the `.desktop` file is created and valid.
- [ ] **Step 3: Run full test suite one final time and commit**.
