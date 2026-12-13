from __future__ import annotations

import json
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Optional

from goal_tracker.leads import compute_leads_dashboard


def get_local_ips() -> list[str]:
    """Return non-loopback IPv4 addresses for accessing the mobile CRM on LAN/Tailscale."""
    ips: list[str] = []
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
        sock.close()
        if ip and not ip.startswith("127."):
            ips.append(ip)
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = str(info[4][0])
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except OSError:
        pass
    return ips


class MobileCrmServer:
    """Lightweight HTTP server exposing a mobile-friendly Add Lead & CRM web UI."""

    def __init__(
        self,
        controller: Any,
        web_dir: Path,
        port: int = 8765,
        on_change: Optional[Callable[[], None]] = None,
    ) -> None:
        self.controller = controller
        self.web_dir = Path(web_dir)
        self.port = port
        self.on_change = on_change
        self._lock = threading.Lock()
        self._httpd: Optional[ThreadingHTTPServer] = None
        self._thread: Optional[threading.Thread] = None

    def start(self) -> bool:
        if self._httpd is not None:
            return True
        server_ref = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                return

            def _send_cors_headers(self) -> None:
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Access-Control-Allow-Private-Network", "true")

            def do_OPTIONS(self) -> None:  # noqa: N802
                self.send_response(204)
                self._send_cors_headers()
                self.end_headers()

            def _send_json(self, code: int, data: dict[str, Any]) -> None:
                body = json.dumps(data).encode("utf-8")
                self.send_response(code)
                self._send_cors_headers()
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self) -> None:  # noqa: N802
                path = self.path.split("?", 1)[0]
                if path in ("/", "/mobile", "/mobile.html"):
                    html_path = server_ref.web_dir / "mobile.html"
                    if not html_path.exists():
                        self.send_error(404, "mobile.html not found")
                        return
                    body = html_path.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if path == "/manifest.webmanifest":
                    mf_path = server_ref.web_dir / "manifest.webmanifest"
                    if not mf_path.exists():
                        self.send_error(404, "manifest.webmanifest not found")
                        return
                    body = mf_path.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/manifest+json; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if path == "/sw.js":
                    sw_path = server_ref.web_dir / "sw.js"
                    if not sw_path.exists():
                        self.send_error(404, "sw.js not found")
                        return
                    body = sw_path.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/javascript; charset=utf-8")
                    self.send_header("Service-Worker-Allowed", "/")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if path == "/api/leads":
                    with server_ref._lock:
                        dash = compute_leads_dashboard(server_ref.controller.leads_state)
                    self._send_json(200, dash)
                    return

                self.send_error(404, "Not found")

            def do_POST(self) -> None:  # noqa: N802
                path = self.path.split("?", 1)[0]
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                except ValueError:
                    length = 0
                raw = self.rfile.read(min(length, 1_000_000))
                try:
                    payload = json.loads(raw.decode("utf-8")) if raw else {}
                except Exception:
                    self._send_json(400, {"ok": False, "message": "Invalid JSON"})
                    return

                if path == "/manifest.webmanifest":
                    mf_path = server_ref.web_dir / "manifest.webmanifest"
                    if not mf_path.exists():
                        self.send_error(404, "manifest.webmanifest not found")
                        return
                    body = mf_path.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/manifest+json; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if path == "/sw.js":
                    sw_path = server_ref.web_dir / "sw.js"
                    if not sw_path.exists():
                        self.send_error(404, "sw.js not found")
                        return
                    body = sw_path.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/javascript; charset=utf-8")
                    self.send_header("Service-Worker-Allowed", "/")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if path == "/api/leads":
                    action_payload = {**payload, "action": "lead_add"}
                elif path == "/api/leads/update":
                    action_payload = {**payload, "action": "lead_update"}
                elif path == "/api/leads/delete":
                    action_payload = {**payload, "action": "lead_delete"}
                else:
                    self.send_error(404, "Not found")
                    return

                with server_ref._lock:
                    result = server_ref.controller.handle_bridge_action(action_payload)
                if result.get("render") and server_ref.on_change is not None:
                    try:
                        server_ref.on_change()
                    except Exception:
                        pass
                self._send_json(200 if result.get("ok") else 400, result)

        try:
            ThreadingHTTPServer.allow_reuse_address = True
            self._httpd = ThreadingHTTPServer(("0.0.0.0", self.port), Handler)
        except OSError:
            self._httpd = None
            return False

        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True, name="mobile-crm-http")
        self._thread.start()
        return True

    def stop(self) -> None:
        if self._httpd is not None:
            try:
                self._httpd.shutdown()
                self._httpd.server_close()
            except Exception:
                pass
            self._httpd = None
            self._thread = None
