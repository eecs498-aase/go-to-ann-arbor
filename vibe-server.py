#!/usr/bin/env python3
"""Serve Go To Ann Arbor's Web/ folder, like `python3 -m http.server 8000 -d Web`, and answer the game's
"describe your vibe" box (Web/js/vibe.js) at POST /api/vibe by asking Claude (Claude Haiku 5.5) which music to play.

The fork is public, so no API key goes in the page: this server uses your own credentials (ANTHROPIC_API_KEY, or an
`ant auth login` profile). Without them, or without the `anthropic` package, /api/vibe answers 503 and the game
falls back to matching keywords, so the music still works.

    python3 vibe-server.py            # opens the game in Chrome; Ctrl+C stops it
    python3 vibe-server.py 8080       # ask for a port (the next free one is used if it's taken, as Docker takes 8000)
    python3 vibe-server.py --no-open  # don't open a browser

For Claude to pick the music: pip install anthropic, and export ANTHROPIC_API_KEY=... first.
"""

import json
import os
import shutil
import subprocess
import sys
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

try:
    import anthropic
except ImportError:  # the game still runs; the text box matches keywords instead
    anthropic = None

MODEL = "claude-haiku-5-5"
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "Web")

# the vibes in Web/js/vibe.js, and what "second" picks among each one's stations
VIBES = {
    "mexican": "Regional Mexican: banda, norteño, corridos, rancheras (station: La Mejor 97.7, Mexico City)",
    "cumbia": "Cumbia (station: Cumbia Total)",
    "latin": "Latin / Spanish: reggaeton, Latin pop, bachata, salsa (station: El Zol 95.3)",
    "hiphop": "Hip hop & rap, boom-bap to West Coast G-funk (station: West Coast)",
    "rnb": "R&B and soul, slow and smooth (station: Classic R&B)",
    "throwbacks": "Throwbacks: 'first' = the 80s (Madonna, Prince, Whitney); 'second' = the 90s and 2000s (Destiny's Child, Britney, TLC)",
    "detroit": "Detroit: 'first' = Exclusively Eminem (all Eminem); 'second' = Radio Motown (Motown and soul)",
}

SYSTEM = (
    "You pick the music in Go To Ann Arbor, a game set in Ann Arbor, Michigan. Many players are far from home, and "
    "the music can bring a little of it back. Given what the player says they want, choose the one vibe below that "
    "fits best, which of its stations ('first' unless the vibe lists a 'second' that fits better), the style of the "
    "beat that plays during police chases, and one short, warm line back to the player (under 90 characters, in the "
    "language they wrote in; Spanish or Spanglish if they did). Example: for \"something that feels like Sunday at "
    "my tía's house\" choose cumbia and say \"Cumbia it is. Say hi to your tía.\"\n\nVibes:\n"
    + "\n".join(f"- {k}: {v}" for k, v in VIBES.items())
)

SCHEMA = {
    "type": "object",
    "properties": {
        "vibe": {"type": "string", "enum": list(VIBES)},
        "pick": {"type": "string", "enum": ["first", "second"]},
        "beat": {"type": "string", "enum": ["cumbia", "dembow", "boombap", "rnb", "disco", "techno"]},
        "line": {"type": "string"},
    },
    "required": ["vibe", "pick", "beat", "line"],
    "additionalProperties": False,
}

client = anthropic.Anthropic() if anthropic else None


def choose_vibe(text):
    """Claude's pick for `text`, as a dict, or None when it can't say (the page then matches keywords)."""
    response = client.messages.create(
        model=MODEL,
        max_tokens=2000,
        system=SYSTEM,
        messages=[{"role": "user", "content": text}],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
    )
    if response.stop_reason != "end_turn":  # a refusal, or cut off: no pick
        return None
    body = next((b.text for b in response.content if b.type == "text"), None)
    return json.loads(body) if body else None


class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path.split("?")[0] != "/api/vibe":
            self.send_error(404)
            return
        if client is None:
            self.answer(503, {"error": "pip install anthropic to ask Claude; matching keywords instead"})
            return
        try:
            length = min(int(self.headers.get("Content-Length") or 0), 65536)
            text = str(json.loads(self.rfile.read(length) or b"{}").get("text", "")).strip()[:200]
        except (ValueError, AttributeError):
            self.answer(400, {"error": "send {\"text\": \"...\"}"})
            return
        if not text:
            self.answer(400, {"error": "say what you want to hear"})
            return
        try:
            pick = choose_vibe(text)
        except anthropic.AuthenticationError:
            self.answer(503, {"error": "no Anthropic credentials: set ANTHROPIC_API_KEY or run `ant auth login`"})
            return
        except anthropic.RateLimitError:
            self.answer(429, {"error": "rate limited; try again in a moment"})
            return
        except anthropic.APIStatusError as e:
            self.answer(502, {"error": f"Claude API error {e.status_code}"})
            return
        except anthropic.APIConnectionError:
            self.answer(502, {"error": "couldn't reach the Claude API"})
            return
        if not pick:
            self.answer(422, {"error": "no pick"})
            return
        self.log_message("vibe: %r -> %s (%s)", text, pick["vibe"], pick["pick"])
        self.answer(200, pick)

    # Quiet while it works: only a request that failed is printed (not the optional lamp-build.js the page tries), so
    # the line saying where the game is stays in view
    def log_request(self, code="-", size="-"):
        if str(code).isdigit() and int(code) >= 400 and not self.path.startswith("/lamp-build.js"):
            super().log_request(code, size)

    def log_error(self, fmt, *args):
        if not self.path.startswith("/lamp-build.js"):
            super().log_error(fmt, *args)

    # Every file is checked with the server before it's used (a 304 when it hasn't changed), so a browser never runs
    # an old copy of one module beside a new copy of another after the game's been updated
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def answer(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # the page asks for a few hundred files at once; the default (5) can drop some
    daemon_threads = True


def make_server(port, tries=20):
    """The game's server on `port`, or on the next free port after it (another program, such as Docker, may have it)."""
    for p in range(port, port + tries):
        try:
            server = Server(("127.0.0.1", p), partial(Handler, directory=WEB))
            return server, server.server_address[1]
        except OSError:
            continue
    sys.exit(f"No free port between {port} and {port + tries - 1}: close something, or pick one: python3 vibe-server.py 9000")


def open_browser(url):
    chrome = "/Applications/Google Chrome.app"
    if sys.platform == "darwin" and os.path.exists(chrome):
        subprocess.Popen(["open", "-a", "Google Chrome", url])
    elif shutil.which("google-chrome"):
        subprocess.Popen(["google-chrome", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        webbrowser.open(url)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    wanted = int(args[0]) if args else 8000
    server, port = make_server(wanted)
    url = f"http://localhost:{port}"
    ai = "Claude picks the music" if client else "no anthropic package: the vibe box matches keywords"
    if port != wanted:
        print(f"(port {wanted} is taken by another program, so the game is on {port})", flush=True)
    print(f"\nGo To Ann Arbor is on  {url}  ({ai})\nLeave this window open while you play; Ctrl+C stops the game.\n", flush=True)
    if "--no-open" not in sys.argv:
        threading.Timer(0.6, open_browser, [url]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
