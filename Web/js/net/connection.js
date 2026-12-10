// The link to a room (design.md §5.1): socket, join and resume, reconnect with backoff, clock sync, and a
// latency/jitter/loss simulator for testing (?netsim=latencyMs,jitterMs,lossPct).

import { PROTOCOL_VERSION } from './protocol.js';
import { setRoomOffset } from './room-clock.js';

const NO_RETRY = new Set([4001, 4002, 4003, 4006]);
const REASONS = { 4001: 'room full', 4002: 'update the game to join', 4003: 'could not join', 4004: 'too many messages', 4005: 'connection went quiet', 4006: 'opened in another tab' };

// On the Xbox, a page's sockets go through the Lamp host's pipe (the same protocol as lampLinks in lamp.js);
// everywhere else a WebSocket.
function openSocket(url) {
  const pipe = window.chrome?.webview && typeof window.chrome.webview.postMessage === 'function' ? window.chrome.webview : null;
  if (!pipe) {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    return ws;
  }
  const id = window.__lampLinkIds = (window.__lampLinkIds || 0) + 1;
  const s = {
    readyState: 0, onopen: null, onmessage: null, onclose: null, onerror: null,
    send(data) {
      if (s.readyState !== 1) return;
      const m = { lamp: 'ws', op: 'send', id };
      if (typeof data === 'string') m.text = data;
      else {
        const b = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        let t = '';
        for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
        m.data = btoa(t);
      }
      pipe.postMessage(m);
    },
    close() {
      if (s.readyState >= 2) return;
      s.readyState = 2;
      pipe.postMessage({ lamp: 'ws', op: 'close', id });
      setTimeout(() => gone(1000), 0);
    }
  };
  function gone(code) {
    if (s.readyState === 3) return;
    s.readyState = 3;
    pipe.removeEventListener('message', heard);
    if (code === 1006) s.onerror?.({});
    s.onclose?.({ code });
  }
  function heard(e) {
    const m = e.data;
    if (!m || m.lamp !== 'ws' || m.id !== id) return;
    if (m.ev === 'open' && s.readyState === 0) { s.readyState = 1; s.onopen?.({}); }
    else if (m.ev === 'message' && s.readyState === 1) {
      let data = m.text;
      if (typeof data !== 'string') {
        const t = atob(m.data || ''), b = new Uint8Array(t.length);
        for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
        data = b.buffer;
      }
      s.onmessage?.({ data });
    } else if (m.ev === 'close') gone(typeof m.code === 'number' ? m.code : 1006);
  }
  pipe.addEventListener('message', heard);
  pipe.postMessage({ lamp: 'ws', op: 'open', id, url });
  return s;
}

function parseNetsim() {
  const raw = new URLSearchParams(location.search).get('netsim');
  if (!raw) return null;
  const [latency = 0, jitter = 0, loss = 0] = raw.split(',').map(Number);
  return { latency, jitter, loss: loss / 100 };
}

export function createConnection({ url, name, look, tier }) {
  const handlers = {};
  const emit = (type, ...args) => (handlers[type] || []).forEach((fn) => fn(...args));
  const netsim = parseNetsim();
  const delayed = (fn) => {
    if (!netsim) return fn();
    if (Math.random() < netsim.loss) return;
    setTimeout(fn, Math.max(0, netsim.latency / 2 + (Math.random() * 2 - 1) * netsim.jitter / 2));
  };

  let ws = null, attempt = 0, retryTimer = null, pingTimer = null, closedByUs = false;
  let resume = null, me = null;
  const samples = []; // { rtt, offset }
  const conn = {
    status: 'connecting', id: null, owner: null,
    on(type, fn) { (handlers[type] ||= []).push(fn); return conn; },
    send(obj) { if (ws?.readyState === 1) delayed(() => ws?.readyState === 1 && ws.send(JSON.stringify(obj))); },
    sendFrame(buf) { if (ws?.readyState === 1 && me !== null) { const copy = netsim ? buf.slice(0) : buf; delayed(() => ws?.readyState === 1 && ws.send(copy)); } },
    setLook(next) { look = next; conn.send({ t: 'look', look }); },
    close() { closedByUs = true; clearTimeout(retryTimer); clearInterval(pingTimer); ws?.close(); setStatus('closed'); },
    get rtt() { return median(samples.map((s) => s.rtt)); }
  };

  function setStatus(status, reason) {
    conn.status = status;
    emit('status', status, reason);
  }

  function median(xs) {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s[s.length >> 1];
  }

  function ping() {
    conn.send({ t: 'ping', c: performance.now() });
  }

  function onPong(m) {
    const now = performance.now();
    const rtt = now - m.c;
    if (!(rtt >= 0 && rtt < 10000)) return;
    samples.push({ rtt, offset: m.r + rtt / 2 - now });
    if (samples.length > 5) samples.shift();
    const med = median(samples.map((s) => s.rtt));
    const good = samples.filter((s) => s.rtt <= med * 2);
    setRoomOffset(median(good.map((s) => s.offset)));
  }

  function onMessage(data) {
    if (typeof data !== 'string') return emit('frame', data);
    let m;
    try { m = JSON.parse(data); } catch { return; }
    switch (m.t) {
      case 'welcome':
        me = conn.id = m.id;
        conn.owner = m.owner;
        resume = m.resume;
        attempt = 0;
        samples.length = 0;
        // a first estimate from the welcome itself; pings refine it
        setRoomOffset(m.roomMs - performance.now(), m.roomStart);
        setStatus('open');
        emit('welcome', m);
        ping(); setTimeout(ping, 300); setTimeout(ping, 800);
        return;
      case 'pong': return onPong(m);
      case 'owner': conn.owner = m.id; return emit('owner', m.id);
      default: return emit(m.t, m);
    }
  }

  function connect() {
    clearTimeout(retryTimer);
    setStatus(attempt ? 'reconnecting' : 'connecting');
    let sock;
    try { sock = openSocket(url); } catch (e) { return scheduleRetry(); }
    ws = sock;
    sock.onopen = () => {
      sock.send(JSON.stringify({ t: 'join', name, look, tier, v: PROTOCOL_VERSION, ...(resume ? { resume } : {}) }));
      clearInterval(pingTimer);
      pingTimer = setInterval(ping, 5000);
    };
    sock.onmessage = (e) => delayed(() => onMessage(e.data));
    sock.onclose = (e) => {
      if (ws !== sock) return;
      ws = null;
      me = null;
      clearInterval(pingTimer);
      emit('disconnected', e.code);
      if (closedByUs) return;
      if (NO_RETRY.has(e.code)) return setStatus('closed', REASONS[e.code]);
      scheduleRetry(e.code === 4004 ? 10000 : 0, REASONS[e.code]);
    };
    sock.onerror = () => {};
  }

  function scheduleRetry(min = 0, reason) {
    const base = Math.min(10000, 1000 * 2 ** attempt++);
    const wait = Math.max(min, base * (0.8 + Math.random() * 0.4));
    setStatus('reconnecting', reason);
    retryTimer = setTimeout(connect, wait);
  }

  connect();
  return conn;
}
