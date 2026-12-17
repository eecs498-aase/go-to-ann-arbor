"""Tests for vibe-server.py: the game served, and /api/vibe asking Claude, with a stand-in for the Anthropic client
(no network, no key, no cost). Run by run-tests.py, or: python3 -m unittest -v tests/test_vibe_server.py"""

import importlib.util
import json
import os
import re
import threading
import types
import unittest
import urllib.error
import urllib.request
from functools import partial
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()
spec = importlib.util.spec_from_file_location("vibe_server", os.path.join(ROOT, "vibe-server.py"))
vs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vs)


# the SDK's error classes, as the server catches them
class APIError(Exception):
    pass


class AuthenticationError(APIError):
    pass


class RateLimitError(APIError):
    pass


class APIStatusError(APIError):
    def __init__(self, status_code=500):
        super().__init__(f"status {status_code}")
        self.status_code = status_code


class APIConnectionError(APIError):
    pass


FAKE_SDK = types.SimpleNamespace(AuthenticationError=AuthenticationError, RateLimitError=RateLimitError,
                                 APIStatusError=APIStatusError, APIConnectionError=APIConnectionError)


class FakeClient:
    """Records each messages.create call and answers as told."""

    def __init__(self, answer=None, stop_reason="end_turn", raises=None):
        self.calls = []
        self.answer, self.stop_reason, self.raises = answer, stop_reason, raises
        self.messages = types.SimpleNamespace(create=self.create)

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.raises:
            raise self.raises
        content = [types.SimpleNamespace(type="text", text=json.dumps(self.answer))] if self.answer is not None else []
        return types.SimpleNamespace(stop_reason=self.stop_reason, content=content)


GOOD = {"vibe": "cumbia", "pick": "first", "beat": "cumbia", "line": "Cumbia it is. Say hi to your tía."}


class VibeServerTest(unittest.TestCase):
    def setUp(self):
        self.saved = (vs.client, vs.anthropic)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), partial(vs.Handler, directory=vs.WEB))
        self.server.handler_class_log = None
        vs.Handler.log_message = lambda *a: None
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        vs.client, vs.anthropic = self.saved

    def post(self, body, path="/api/vibe"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data=data, method="POST", headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            raw = e.read()
            return e.code, json.loads(raw) if raw.startswith(b"{") else raw

    def use(self, client):
        vs.client, vs.anthropic = client, FAKE_SDK
        return client

    # --- the game is served ---------------------------------------------------------------------------------------
    def test_serves_the_game(self):
        with urllib.request.urlopen(self.base + "/index.html") as r:
            self.assertEqual(r.status, 200)
            self.assertIn(b"Go To Ann Arbor", r.read())

    def test_serves_the_new_modules_and_assets(self):
        for path in ["/js/witch.js", "/js/vibe.js", "/js/car-songs.js", "/assets/audio/the-victors-1914.m4a", "/assets/tarot/M0.jpg"]:
            with urllib.request.urlopen(self.base + path) as r:
                self.assertEqual(r.status, 200, path)
                self.assertGreater(len(r.read()), 100, path)

    def test_listens_on_this_computer_only(self):
        server, port = vs.make_server(0)
        try:
            self.assertEqual(server.server_address[0], "127.0.0.1")
        finally:
            server.server_close()

    def test_files_are_checked_before_use_so_no_old_copy_runs(self):
        with urllib.request.urlopen(self.base + "/js/witch.js") as r:
            self.assertEqual(r.headers.get("Cache-Control"), "no-cache")
            r.read()

    def test_a_taken_port_moves_to_the_next_free_one(self):
        import socket
        busy = socket.socket()
        busy.bind(("127.0.0.1", 0))
        busy.listen(1)
        taken = busy.getsockname()[1]
        try:
            server, port = vs.make_server(taken)
            try:
                self.assertNotEqual(port, taken)
                self.assertGreater(port, taken)
            finally:
                server.server_close()
        finally:
            busy.close()

    def test_handles_a_burst_of_requests(self):
        from concurrent.futures import ThreadPoolExecutor
        server, port = vs.make_server(0)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            def get(i):
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/assets/tarot/M{i % 22}.jpg") as r:
                    return r.status, len(r.read())
            with ThreadPoolExecutor(64) as pool:
                results = list(pool.map(get, range(200)))
            self.assertTrue(all(status == 200 and n > 1000 for status, n in results))
        finally:
            server.shutdown()
            server.server_close()

    # --- /api/vibe ------------------------------------------------------------------------------------------------
    def test_no_anthropic_package_answers_503_so_the_page_matches_words(self):
        vs.client = None
        status, body = self.post({"text": "cumbia"})
        self.assertEqual(status, 503)
        self.assertIn("error", body)

    def test_asks_claude_haiku_5_5_with_a_json_schema_and_low_effort(self):
        fake = self.use(FakeClient(GOOD))
        status, body = self.post({"text": "something that feels like Sunday at my tía's house"})
        self.assertEqual((status, body), (200, GOOD))
        call = fake.calls[0]
        self.assertEqual(call["model"], "claude-haiku-5-5")
        self.assertEqual(call["output_config"]["effort"], "low")
        self.assertEqual(call["output_config"]["format"]["type"], "json_schema")
        self.assertEqual(call["messages"], [{"role": "user", "content": "something that feels like Sunday at my tía's house"}])
        self.assertNotIn("thinking", call, "adaptive thinking is the default; budget_tokens would be rejected")
        self.assertIn("tía", call["system"])

    def test_long_text_is_cut_to_200_characters(self):
        fake = self.use(FakeClient(GOOD))
        self.post({"text": "x" * 5000})
        self.assertEqual(len(fake.calls[0]["messages"][0]["content"]), 200)

    def test_empty_text_is_400(self):
        self.use(FakeClient(GOOD))
        self.assertEqual(self.post({"text": "   "})[0], 400)

    def test_bad_json_is_400(self):
        self.use(FakeClient(GOOD))
        self.assertEqual(self.post(b"{not json")[0], 400)

    def test_a_refusal_is_422_and_no_pick(self):
        self.use(FakeClient(None, stop_reason="refusal"))
        self.assertEqual(self.post({"text": "hm"})[0], 422)

    def test_no_credentials_is_503(self):
        self.use(FakeClient(raises=AuthenticationError("no key")))
        self.assertEqual(self.post({"text": "banda"})[0], 503)

    def test_rate_limited_is_429(self):
        self.use(FakeClient(raises=RateLimitError("slow down")))
        self.assertEqual(self.post({"text": "banda"})[0], 429)

    def test_api_error_is_502(self):
        self.use(FakeClient(raises=APIStatusError(529)))
        self.assertEqual(self.post({"text": "banda"})[0], 502)

    def test_unreachable_api_is_502(self):
        self.use(FakeClient(raises=APIConnectionError("offline")))
        self.assertEqual(self.post({"text": "banda"})[0], 502)

    def test_other_paths_are_404(self):
        self.use(FakeClient(GOOD))
        self.assertEqual(self.post({"text": "x"}, path="/api/other")[0], 404)

    # --- the server and the page agree ------------------------------------------------------------------------------
    def test_schema_vibes_are_the_pages_vibes(self):
        js = read("Web", "js", "vibe.js")
        page = re.findall(r"\{ id: '(\w+)', name: '[^']+', about:", js)
        self.assertEqual(sorted(vs.SCHEMA["properties"]["vibe"]["enum"]), sorted(page))
        self.assertEqual(sorted(vs.VIBES), sorted(page))

    def test_schema_beats_are_the_chase_beats_styles(self):
        js = read("Web", "js", "chaos-beat.js")
        styles = set(re.findall(r"^  (\w+): \{ bpm:", js, re.M))
        self.assertTrue(set(vs.SCHEMA["properties"]["beat"]["enum"]) <= styles)

    def test_schema_is_strict(self):
        self.assertFalse(vs.SCHEMA["additionalProperties"])
        self.assertEqual(sorted(vs.SCHEMA["required"]), ["beat", "line", "pick", "vibe"])


if __name__ == "__main__":
    unittest.main()
