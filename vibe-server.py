#!/usr/bin/env python3
"""Serve Go To Ann Arbor's Web/ folder, like `python3 -m http.server 8000 -d Web`, and answer the game's
"describe your vibe" box (Web/js/vibe.js) at POST /api/vibe by asking Claude (Claude Haiku 5.5) which music to play.

The fork is public, so no API key goes in the page: this server uses your own credentials (ANTHROPIC_API_KEY, or an
`ant auth login` profile). Without them, or without the `anthropic` package, /api/vibe answers 503 and the game
falls back to matching keywords, so the music still works.

    pip install anthropic
    export ANTHROPIC_API_KEY=...
    python3 vibe-server.py            # then open http://localhost:8000
"""

import json
import os
import sys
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

    def answer(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=WEB))
    ai = "Claude picks the music" if client else "no anthropic package: the vibe box matches keywords"
    print(f"Go To Ann Arbor on http://localhost:{port} ({ai})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
