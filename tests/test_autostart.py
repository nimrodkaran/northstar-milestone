from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from goal_tracker.autostart import AutostartManager
from goal_tracker.tray import format_tray_status


class TestAutostartManager(unittest.TestCase):
    def test_enable_disable_and_validate_desktop_entry(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            desktop_path = Path(tmpdir) / "autostart" / "goal-countdown-app.desktop"
            main_script = Path(tmpdir) / "main.py"
            main_script.write_text("#!/usr/bin/env python3\n", encoding="utf-8")

            mgr = AutostartManager(desktop_path=desktop_path, main_script=main_script)
            self.assertFalse(mgr.is_enabled())

            self.assertTrue(mgr.set_enabled(True))
            self.assertTrue(mgr.is_enabled())
            text = desktop_path.read_text(encoding="utf-8")
            self.assertIn(f"Exec=/usr/bin/python3 {main_script} --tray --widget", text)
            self.assertIn("X-GNOME-Autostart-enabled=true", text)

            validator = shutil.which("desktop-file-validate")
            if validator:
                proc = subprocess.run([validator, str(desktop_path)], capture_output=True, text=True)
                self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)

            self.assertFalse(mgr.set_enabled(False))
            self.assertFalse(mgr.is_enabled())
            self.assertFalse(desktop_path.exists())

    def test_format_tray_status(self):
        payload = {
            "title": "Road to $1M",
            "countdown": {"days": 276},
            "metrics": {"formatted_current": "$50,000", "percentage": 5.0},
            "habits": {"today_completed_count": 2, "today_scheduled_count": 3},
        }
        label, summary = format_tray_status(payload)
        self.assertEqual(label, "276d · 2/3")
        self.assertEqual(summary, "Road to $1M · $50,000 (5.0%)")


if __name__ == "__main__":
    unittest.main()
