#!/usr/bin/env python3
"""Entry point for the Goal Countdown & Habit Tracker Desktop App."""

import sys

from goal_tracker.ui import run_app


if __name__ == "__main__":
    start_minimized = "--tray" in sys.argv[1:]
    force_widget = "--widget" in sys.argv[1:]
    sys.exit(run_app(start_minimized=start_minimized, force_widget=force_widget))
