from __future__ import annotations

import cgi
import json
import mimetypes
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from detector import detect_pigs


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
UPLOAD_DIR = ROOT / "uploads"
MAX_UPLOAD_BYTES = 20 * 1024 * 1024


class PigLocatorHandler(BaseHTTPRequestHandler):
    server_version = "PigLocator/0.1"

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/":
            self._send_file(STATIC_DIR / "index.html")
            return

        static_path = (STATIC_DIR / path.lstrip("/")).resolve()
        if STATIC_DIR in static_path.parents and static_path.is_file():
            self._send_file(static_path)
            return

        self._send_json({"error": "Not found"}, status=404)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/detect":
            self._send_json({"error": "Not found"}, status=404)
            return

        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            self._send_json({"error": "No file was uploaded."}, status=400)
            return
        if length > MAX_UPLOAD_BYTES:
            self._send_json({"error": "File is larger than 20 MB."}, status=413)
            return

        content_type = self.headers.get("Content-Type", "")
        if not content_type.startswith("multipart/form-data"):
            self._send_json({"error": "Use multipart/form-data with a file field."}, status=400)
            return

        form = cgi.FieldStorage(
            fp=self.rfile,
            headers=self.headers,
            environ={
                "REQUEST_METHOD": "POST",
                "CONTENT_TYPE": content_type,
                "CONTENT_LENGTH": str(length),
            },
        )

        file_item = form["file"] if "file" in form else None
        if file_item is None or not getattr(file_item, "filename", ""):
            self._send_json({"error": "Missing file field."}, status=400)
            return

        original_name = Path(file_item.filename).name
        suffix = Path(original_name).suffix.lower()
        if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
            self._send_json({"error": "Please upload an image: JPG, PNG, WEBP, or BMP."}, status=400)
            return

        UPLOAD_DIR.mkdir(exist_ok=True)
        saved_name = f"{int(time.time() * 1000)}_{original_name}"
        saved_path = UPLOAD_DIR / saved_name
        with saved_path.open("wb") as output:
            output.write(file_item.file.read())

        try:
            result = detect_pigs(saved_path)
        except Exception as exc:  # Keep the web API friendly while surfacing the issue.
            self._send_json({"error": f"Detection failed: {exc}"}, status=500)
            return

        result["filename"] = original_name
        self._send_json(result)

    def log_message(self, fmt: str, *args: object) -> None:
        print(f"[{self.log_date_time_string()}] {fmt % args}")

    def _send_file(self, path: Path) -> None:
        content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, payload: dict, status: int = 200) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), PigLocatorHandler)
    print(f"Pig locator is running at http://127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
