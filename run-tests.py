#!/usr/bin/env python3
"""Test the Witch of the Diag, your vibe, the chase beat and the Michigan car, and measure how much of their code the
tests run.

    python3 run-tests.py            run everything; exits 1 if anything fails or coverage is too low
    python3 run-tests.py --show     open the browser tests in Chrome and watch them pass (Ctrl+C to stop)
    python3 run-tests.py --streams  also check each radio stream answers with audio (needs the internet)

What it does, with nothing to install but Google Chrome:
1. Serves the game's Web/ folder (and tests/ beside it) on a free local port.
2. Runs tests/index.html in headless Chrome, with Chrome's own JavaScript coverage on (the DevTools protocol's
   Profiler.startPreciseCoverage), and lists every test passed or failed.
3. Reports line and function coverage of each new module, and fails under COVERAGE_MIN.
4. Starts the game the way a player does (python3 vibe-server.py), opens it in Chrome with the GPU on, and waits for
   the city to be built and drawn: any error thrown, or a witch, the music or the cards button missing, fails the run.
5. Runs the vibe server's Python tests (tests/test_vibe_server.py).
"""

import base64
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "Web")
TESTS = os.path.join(ROOT, "tests")
# the new modules, each held to the coverage floor; radio.js and parked-cars.js changed in part, so only reported
COVERED = ["witch.js", "tarot-deck.js", "card-art.js", "vibe.js", "chaos-beat.js", "car-songs.js"]
REPORTED = ["radio.js"]
COVERAGE_MIN = 80.0
NEW_FILES = COVERED + REPORTED + ["parked-cars.js", "main.js"]

GREEN, RED, YELLOW, DIM, BOLD, END = ("\033[32m", "\033[31m", "\033[33m", "\033[2m", "\033[1m", "\033[0m") if sys.stdout.isatty() else ("",) * 6


# ---------------------------------------------------------------------------------------------------------------------
# the local server: Web/ at /, tests/ at /tests/, two of the repo's files at /__repo/, and a stand-in /api/vibe
# ---------------------------------------------------------------------------------------------------------------------
MOCK = {"mode": "503"}
MOCK_ANSWERS = {
    "ok": (200, {"vibe": "detroit", "pick": "second", "beat": "techno", "line": "Motown it is!"}),
    "badvibe": (200, {"vibe": "polka", "pick": "first", "beat": "march", "line": "Oompah!"}),
    "503": (503, {"error": "no AI in the tests"}),
}


class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        clean = path.split("?")[0].split("#")[0]
        if clean.startswith("/tests/"):
            return os.path.join(TESTS, os.path.normpath(clean[len("/tests/"):]).lstrip("/."))
        if clean in ("/__repo/credits.json", "/__repo/README.md"):
            return os.path.join(ROOT, clean[len("/__repo/"):])
        return super().translate_path(path)

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length)
        if self.path == "/__mock":
            MOCK["mode"] = json.loads(body or b"{}").get("mode", "503")
            return self.answer(200, {"mode": MOCK["mode"]})
        if self.path.split("?")[0] == "/api/vibe":
            status, data = MOCK_ANSWERS.get(MOCK["mode"], MOCK_ANSWERS["503"])
            return self.answer(status, data)
        self.send_error(404)

    def answer(self, status, data):
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # (the default 5 drops a browser's burst of requests)
    daemon_threads = True


def serve():
    server = Server(("127.0.0.1", 0), partial(Handler, directory=WEB))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}"


# ---------------------------------------------------------------------------------------------------------------------
# Chrome, driven over the DevTools protocol (a WebSocket, spoken here with the standard library alone)
# ---------------------------------------------------------------------------------------------------------------------
def find_chrome():
    for c in [os.environ.get("CHROME"), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
              shutil.which("google-chrome"), shutil.which("google-chrome-stable"), shutil.which("chromium"), shutil.which("chromium-browser")]:
        if c and os.path.exists(c):
            return c
    sys.exit("Google Chrome not found: install it, or set CHROME=/path/to/chrome")


class WebSocket:
    def __init__(self, url):
        m = re.match(r"ws://([^:/]+):(\d+)(/.*)", url)
        self.sock = socket.create_connection((m.group(1), int(m.group(2))), timeout=120)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET {m.group(3)} HTTP/1.1\r\nHost: {m.group(1)}:{m.group(2)}\r\nUpgrade: websocket\r\n"
                           f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        head = b""
        while b"\r\n\r\n" not in head:
            head += self.sock.recv(1)
        if b" 101 " not in head.split(b"\r\n")[0]:
            raise RuntimeError(f"DevTools refused the connection: {head[:200]!r}")

    def _read(self, n):
        buf = bytearray()
        while len(buf) < n:
            chunk = self.sock.recv(n - len(buf))
            if not chunk:
                raise ConnectionError("DevTools closed the connection")
            buf += chunk
        return bytes(buf)

    def send(self, text):
        data = text.encode()
        head = bytes([0x81])
        n = len(data)
        head += bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", n)
        mask = os.urandom(4)
        self.sock.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        parts = []
        while True:
            b0, b1 = self._read(2)
            n = b1 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            payload = self._read(n)
            op = b0 & 0x0F
            if op == 9:  # ping
                self.sock.sendall(bytes([0x8A, 0x80]) + os.urandom(4))
                continue
            if op == 8:
                raise ConnectionError("DevTools closed the connection")
            parts.append(payload)
            if b0 & 0x80:
                return b"".join(parts).decode("utf-8", "replace")


class DevTools:
    def __init__(self, ws_url):
        self.ws = WebSocket(ws_url)
        self.next_id = 0
        self.events = []

    def call(self, method, params=None):
        self.next_id += 1
        my = self.next_id
        self.ws.send(json.dumps({"id": my, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == my:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})
            if "method" in msg:
                self.events.append(msg)

    def evaluate(self, expression):
        r = self.call("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True})
        return r.get("result", {}).get("value")


def start_chrome(chrome, profile):
    proc = subprocess.Popen([chrome, "--headless=new", "--remote-debugging-port=0", f"--user-data-dir={profile}",
                             "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required",
                             "--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--mute-audio", "--window-size=1280,800",
                             *(["--use-angle=metal"] if sys.platform == "darwin" else []), "about:blank"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    port_file = os.path.join(profile, "DevToolsActivePort")
    for _ in range(200):
        if os.path.exists(port_file) and open(port_file).read().strip():
            break
        time.sleep(0.05)
    else:
        proc.kill()
        sys.exit("Chrome didn't start its DevTools port")
    port = open(port_file).read().split()[0]
    for _ in range(100):
        try:
            pages = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list"))
            page = next(p for p in pages if p.get("type") == "page")
            return proc, page["webSocketDebuggerUrl"]
        except (OSError, StopIteration):
            time.sleep(0.1)
    proc.kill()
    sys.exit("Chrome opened no page")


# ---------------------------------------------------------------------------------------------------------------------
# coverage: V8's block counts mapped onto each file's lines
# ---------------------------------------------------------------------------------------------------------------------
NOT_CODE = re.compile(r"^(//.*|/\*.*|\*.*|[\]\)\}]+[;,)]*|\}\s*(else|catch|finally)?\s*\{?|)$")


def coverage_of(entry, source):
    # V8's offsets count UTF-16 units; the line starts in those units
    starts, unit = [0], 0
    for ch in source:
        unit += 2 if ord(ch) > 0xFFFF else 1
        if ch == "\n":
            starts.append(unit)
    lines = source.split("\n")
    ranges = []
    for fn in entry["functions"]:
        for r in fn["ranges"]:
            ranges.append((r["startOffset"], r["endOffset"], r["count"]))
    ranges.sort(key=lambda r: (r[0], -r[1]))

    def count_at(pos):
        best = None
        for s, e, c in ranges:
            if s > pos:
                break
            if pos < e and (best is None or e - s < best[1] - best[0]):
                best = (s, e, c)
        return best[2] if best else 0

    hit, total, missed = 0, 0, []
    for i, text in enumerate(lines):
        stripped = text.strip()
        if NOT_CODE.match(stripped):
            continue
        indent = len(text) - len(text.lstrip())
        pos = starts[i] + sum(2 if ord(ch) > 0xFFFF else 1 for ch in text[:indent])
        total += 1
        if count_at(pos) > 0:
            hit += 1
        else:
            missed.append(i + 1)
    fns = [f for f in entry["functions"] if f["functionName"]]
    fn_hit = sum(1 for f in fns if f["ranges"][0]["count"] > 0)
    return hit, total, missed, fn_hit, len(fns)


def spans(nums):
    out, start, prev = [], None, None
    for n in nums:
        if start is None:
            start = prev = n
        elif n == prev + 1:
            prev = n
        else:
            out.append(f"{start}" if start == prev else f"{start}-{prev}")
            start = prev = n
    if start is not None:
        out.append(f"{start}" if start == prev else f"{start}-{prev}")
    return ", ".join(out)


# ---------------------------------------------------------------------------------------------------------------------
# the run
# ---------------------------------------------------------------------------------------------------------------------
def run_browser_tests(dt, base):
    dt.call("Profiler.enable")
    dt.call("Profiler.startPreciseCoverage", {"callCount": True, "detailed": True})
    dt.call("Runtime.enable")
    dt.call("Page.enable")
    dt.call("Page.navigate", {"url": f"{base}/tests/index.html"})
    deadline = time.time() + 300
    results = None
    while time.time() < deadline:
        time.sleep(0.5)
        try:
            raw = dt.evaluate("JSON.stringify(window.__testResults ?? null)")
        except RuntimeError:
            continue
        if raw and raw != "null":
            results = json.loads(raw)
            break
    cov = dt.call("Profiler.takePreciseCoverage")["result"]
    dt.call("Profiler.stopPreciseCoverage")
    return results, cov


def print_results(results):
    print(f"\n{BOLD}Browser tests{END}")
    suite = None
    for r in results:
        if r["suite"] != suite:
            suite = r["suite"]
            print(f"  {BOLD}{suite}{END}")
        mark = f"{GREEN}✓{END}" if r["ok"] else f"{RED}✗{END}"
        print(f"    {mark} {r['name']} {DIM}({r['ms']} ms){END}")
        if not r["ok"]:
            for line in (r["error"] or "").splitlines()[:6]:
                print(f"        {RED}{line}{END}")
    failed = [r for r in results if not r["ok"]]
    color = RED if failed else GREEN
    print(f"  {color}{BOLD}{len(results) - len(failed)} passed, {len(failed)} failed{END}")
    return not failed


def print_coverage(cov):
    print(f"\n{BOLD}Coverage of the new code (lines run by the tests){END}")
    ok = True
    for name in COVERED + REPORTED:
        entry = next((e for e in cov if e["url"].endswith(f"/js/{name}")), None)
        if not entry:
            print(f"  {RED}{name:16} never loaded{END}")
            ok = ok and name not in COVERED
            continue
        source = open(os.path.join(WEB, "js", name), encoding="utf-8").read()
        hit, total, missed, fh, ft = coverage_of(entry, source)
        pct = 100 * hit / max(1, total)
        floor = name in COVERED
        good = pct >= COVERAGE_MIN or not floor
        ok = ok and good
        color = GREEN if pct >= COVERAGE_MIN else YELLOW if not floor else RED
        note = "" if floor else f"{DIM} (changed in part: reported, no floor){END}"
        print(f"  {color}{name:16} {pct:5.1f}% of {total:4} lines   functions {fh}/{ft}{END}{note}")
        if missed and pct < 100:
            print(f"      {DIM}not run: lines {spans(missed)[:300]}{END}")
    print(f"  {'' if ok else RED}floor: {COVERAGE_MIN:.0f}% of lines in each new module{END}")
    return ok


PLAY_SCRIPT = """(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const press = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
  const panel = () => document.querySelector('.witch-panel:not([hidden])');
  const out = {};
  // (a first visit's card, and the game held still behind it: welcome.js)
  document.querySelector('[data-welcome="free"]').click(); await wait(300);
  document.getElementById('tp-witch-diag').click(); await wait(1500);
  press('KeyF'); await wait(400);
  out.chooser = !!panel()?.querySelector('[data-spread]');
  press('Digit2'); press('KeyF'); await wait(2500);
  out.cards = panel()?.querySelectorAll('.witch-spread .tcard').length || 0;
  out.title = panel()?.querySelector('h2')?.textContent || null;
  press('Escape'); await wait(300);
  // (parked cars are made as the camera reaches them: give the stall's a moment, and try again if it wasn't there yet)
  document.getElementById('tp-michigancar').click(); await wait(4000);
  for (let tries = 0; tries < 3; tries++) {
    press('KeyF'); await wait(2000);
    out.radio = document.getElementById('radio-station')?.textContent || null;
    if (out.radio === 'Hail to the Victors') break;
    press('KeyF'); await wait(1500);
    document.getElementById('tp-michigancar').click(); await wait(4000);
  }
  press('KeyF'); await wait(1500);
  document.getElementById('tp-airport')?.click(); await wait(2000);
  press('KeyI'); await wait(400);
  document.querySelector('#game-panel [data-act="cards"]')?.click(); await wait(400);
  out.pocket = panel()?.querySelector('h2')?.textContent === 'Your pocket deck';
  press('Escape'); await wait(300);
  // (the ones on the list that open a card of their own: all of it on the screen)
  out.offscreen = [];
  for (const id of ['murals', 'itemhunt', 'nightrun']) {
    press('KeyJ'); await wait(400);
    document.querySelector(`#game-panel [data-act="go"][data-id="${id}"]`)?.click(); await wait(500);
    const card = document.querySelector('.popover:popover-open'), r = card?.getBoundingClientRect();
    if (!r || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.offscreen.push(id);
    card?.hidePopover();
  }
  return JSON.stringify(out);
})()"""


def start_game_server():
    """python3 vibe-server.py, as a player starts the game: returns the process and the address it printed."""
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    proc = subprocess.Popen([sys.executable, "-u", os.path.join(ROOT, "vibe-server.py"), str(port), "--no-open"], cwd=ROOT,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for _ in range(100):
        line = proc.stdout.readline()
        m = re.search(r"http://localhost:(\d+)", line or "")
        if m:
            return proc, f"http://127.0.0.1:{m.group(1)}"
    proc.kill()
    raise RuntimeError("vibe-server.py didn't say where the game is")


def boot_test(dt, seconds=150):
    """The game itself, started with vibe-server.py: built, drawn and running, with nothing thrown."""
    print(f"\n{BOLD}Boot test: the game starts with python3 vibe-server.py, builds the city and runs{END} {DIM}(up to {seconds} s){END}")
    try:
        server, base = start_game_server()
    except Exception as e:
        print(f"  {RED}✗ {e}{END}")
        return False
    print(f"  {GREEN}✓{END} vibe-server.py serves the game at {base}")
    ok = True
    try:
        dt.events.clear()
        t0 = time.time()
        dt.call("Page.navigate", {"url": f"{base}/index.html"})
        built = drawn = None
        logs, errors = [], []
        seen = 0
        while time.time() - t0 < seconds:
            time.sleep(1)
            try:
                dt.evaluate("1")  # (DevTools' events are read while a reply is awaited: this asks, so they come in)
            except RuntimeError:
                pass
            for ev in dt.events[seen:]:
                if ev["method"] == "Runtime.exceptionThrown":
                    d = ev["params"]["exceptionDetails"]
                    errors.append((d.get("exception", {}).get("description") or d.get("text", "")).splitlines()[0])
                elif ev["method"] == "Runtime.consoleAPICalled":
                    text = " ".join(str(a.get("value", a.get("description", ""))) for a in ev["params"]["args"])
                    logs.append(text)
                    if "the game was built" in text and built is None:
                        built = time.time() - t0
                    if "frames a second" in text and built is not None and drawn is None:
                        drawn = time.time() - t0
                    if re.search(r"\bError:|SyntaxError|TypeError|ReferenceError", text) and "NotAllowedError" not in text:
                        errors.append(text[:200])
            seen = len(dt.events)
            if drawn and time.time() - t0 > drawn + 5:
                break
        # then play it as a player would: Teleport to the witch, F (choose), F (shuffle), a reading; Teleport to the
        # Michigan car, F, and its song on the radio; far from any witch, the pocket deck in your bag
        played = {}
        if drawn is not None:
            played = json.loads(dt.evaluate(PLAY_SCRIPT) or "{}")
        on_page = dt.evaluate("JSON.stringify(['btn-todo', 'btn-you', 'btn-vibe', 'tp-witch-diag', 'tp-witch-kerrytown', 'tp-witch-georgetown', 'tp-michigancar']"
                              ".filter((id) => !document.getElementById(id)))") or "[]"
        missing = json.loads(on_page)
        parked = any("[michigan car] parked" in l for l in logs)
        def line(good, text):
            print(f"  {GREEN + '✓' if good else RED + '✗'}{END} {text}")
        line(built is not None, f"the city was built{f' in {built:.0f} s' if built else ''}")
        line(drawn is not None, "the game is drawing frames" if drawn else "no frames drawn")
        line(not missing, "the witches' Teleports, the music button, To do and You are on the page" if not missing else f"missing: {', '.join(missing)}")
        line(parked, "the Michigan car parked by the Big House")
        if drawn is not None:
            line(played.get("chooser"), "Teleport → The Witch of the Diag, F: she asks what kind of reading")
            line(played.get("cards") == 3 and played.get("title") == "The Witch of the Diag", f"F again: she lays {played.get('cards')} cards ({played.get('title')})")
            line(played.get("radio") == "Hail to the Victors", f"Teleport → The Michigan Car, F: the radio plays {played.get('radio')!r}")
            line(played.get("pocket"), "I, far from the witches: the pocket deck in your bag asks what kind of reading")
            line(played.get("offscreen") == [], "To do, Go: the murals', the Item Hunt's and the Night Run's cards open on the screen"
                 if played.get("offscreen") == [] else f"off the screen: {', '.join(played.get('offscreen') or ['(not reached)'])}")
        line(not errors, "no errors thrown" if not errors else f"{len(errors)} error(s):")
        for e in errors[:8]:
            print(f"      {RED}{e}{END}")
        ok = (built is not None and drawn is not None and not missing and parked and not errors and played.get("chooser")
              and played.get("cards") == 3 and played.get("radio") == "Hail to the Victors" and played.get("pocket")
              and played.get("offscreen") == [])
    finally:
        server.kill()
    return ok


def python_tests():
    print(f"\n{BOLD}Vibe server tests (Python){END}")
    r = subprocess.run([sys.executable, "-m", "unittest", "-v", "tests/test_vibe_server.py"], cwd=ROOT, capture_output=True, text=True)
    for line in r.stderr.splitlines():
        if line.endswith("... ok"):
            print(f"    {GREEN}✓{END} {line[:-6]}")
        elif "... FAIL" in line or "... ERROR" in line:
            print(f"    {RED}✗ {line}{END}")
        elif line.startswith(("FAIL:", "ERROR:", "AssertionError", "Traceback")) or (r.returncode and line.strip()):
            print(f"      {DIM}{line}{END}")
    tail = [l for l in r.stderr.splitlines() if l.startswith(("Ran ", "OK", "FAILED"))]
    print(f"  {(GREEN if r.returncode == 0 else RED) + BOLD}{' · '.join(tail)}{END}")
    return r.returncode == 0


def stream_check():
    print(f"\n{BOLD}Radio streams answer with audio (internet){END}")
    src = open(os.path.join(WEB, "js", "radio.js"), encoding="utf-8").read()
    stw = lambda c: f"https://playerservices.streamtheworld.com/api/livestream-redirect/{c}.mp3"
    ok = True
    for call, url in re.findall(r"call: '([^']+)'.*?url: (STW\('[^']+'\)|'[^']+')", src):
        url = stw(url[5:-2]) if url.startswith("STW") else url.strip("'")
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=10) as res:
                kind = res.headers.get("Content-Type", "")
                good = res.status == 200 and ("audio" in kind or "mpeg" in kind or "aac" in kind or "ogg" in kind)
                res.read(4096)
        except Exception as e:
            good, kind = False, str(e)[:60]
        ok = ok and good
        print(f"  {GREEN + '✓' if good else RED + '✗'}{END} {call:20} {DIM}{kind}{END}")
    return ok


def main():
    args = set(sys.argv[1:])
    server, base = serve()
    if "--show" in args:
        url = f"{base}/tests/index.html"
        print(f"Serving the tests at {url} (Ctrl+C to stop)")
        subprocess.run(["open", "-a", "Google Chrome", url] if sys.platform == "darwin" else ["xdg-open", url])
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            return 0
    chrome = find_chrome()
    profile = tempfile.mkdtemp(prefix="gtaa-tests-")
    proc, ws = start_chrome(chrome, profile)
    ok = True
    try:
        dt = DevTools(ws)
        results, cov = run_browser_tests(dt, base)
        if results is None:
            print(f"{RED}The browser tests never finished.{END}")
            ok = False
        else:
            ok = print_results(results) and ok
            ok = print_coverage(cov) and ok
        if "--no-boot" not in args:
            ok = boot_test(dt) and ok
    finally:
        proc.kill()
        shutil.rmtree(profile, ignore_errors=True)
        server.shutdown()
    ok = python_tests() and ok
    if "--streams" in args:
        ok = stream_check() and ok
    print(f"\n{(GREEN + BOLD + 'ALL GOOD ✓') if ok else (RED + BOLD + 'SOMETHING FAILED ✗ (see above)')}{END}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
