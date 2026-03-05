"""
TicketZone — Flask Local Network Server
Run: python app.py
Then open http://<your-local-ip>:5000 on any device on your network.
"""

from flask import Flask, send_from_directory
import socket
import os

app = Flask(__name__, static_folder="static")

# ── Routes ──────────────────────────────────────────────

@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")

@app.route("/admin")
@app.route("/admin.html")
def admin():
    return send_from_directory(app.static_folder, "admin.html")

# Serve all other static files (CSS, JS, etc.)
@app.route("/<path:filename>")
def static_files(filename):
    return send_from_directory(app.static_folder, filename)

# ── Helpers ─────────────────────────────────────────────

def get_local_ip():
    """Returns the machine's local network IP address."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"

# ── Entry point ──────────────────────────────────────────

if __name__ == "__main__":
    local_ip = get_local_ip()
    port     = 5000

    print("\n" + "═" * 50)
    print("  🎟️  TICKETZONE SERVER STARTING")
    print("═" * 50)
    print(f"  Local:    http://localhost:{port}")
    print(f"  Network:  http://{local_ip}:{port}")
    print(f"  Admin:    http://{local_ip}:{port}/admin")
    print("═" * 50)
    print("  Share the Network URL with anyone on your")
    print("  Wi-Fi to let them browse and buy tickets.")
    print("═" * 50)
    print("  Press Ctrl+C to stop the server.\n")

    # host="0.0.0.0" makes Flask listen on all network interfaces
    app.run(host="0.0.0.0", port=port, debug=False)
