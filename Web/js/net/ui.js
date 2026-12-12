// The multiplayer panel (design.md §5): play-with-friends button, room link, player list, chat and toasts.
// All names and chat go in with textContent, never as HTML.

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

// Keys typed into the panel stay in the panel: the game listens for keys on the window.
const keepKeys = (input) => ['keydown', 'keyup', 'keypress'].forEach((t) => input.addEventListener(t, (e) => e.stopPropagation()));

// onJoin(text): the room code (or a room link) typed in; returns an error to show, or nothing once joining
export function createMultiplayerUI({ onStart, onJoin, onLeave, onChat, onName, getName }) {
  const root = el('div', 'mp');
  root.id = 'multiplayer';

  const toggle = el('button', 'mp-toggle', 'Play with friends');
  toggle.type = 'button';
  const panel = el('div', 'mp-panel');
  panel.hidden = true;

  const status = el('div', 'mp-status');
  const nameRow = el('label', 'mp-name');
  nameRow.append(el('span', null, 'Your name'));
  const nameInput = el('input');
  nameInput.maxLength = 20;
  nameInput.value = getName();
  keepKeys(nameInput);
  nameInput.addEventListener('change', () => onName(nameInput.value.trim()));
  nameRow.append(nameInput);

  const linkRow = el('div', 'mp-link');
  const linkText = el('input');
  linkText.readOnly = true;
  keepKeys(linkText);
  const copy = el('button', null, 'Copy link');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(linkText.value); copy.textContent = 'Copied'; }
    catch { linkText.select(); copy.textContent = 'Press ⌘C'; }
    setTimeout(() => { copy.textContent = 'Copy link'; }, 1500);
  });
  linkRow.append(linkText, copy);

  // The room's code on its own, for reading out or typing into another copy of the game
  const codeRow = el('div', 'mp-link mp-code');
  const codeText = el('input');
  codeText.readOnly = true;
  codeText.setAttribute('aria-label', 'Room code');
  keepKeys(codeText);
  const copyCode = el('button', null, 'Copy code');
  copyCode.type = 'button';
  copyCode.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(codeText.value); copyCode.textContent = 'Copied'; }
    catch { codeText.select(); copyCode.textContent = 'Press ⌘C'; }
    setTimeout(() => { copyCode.textContent = 'Copy code'; }, 1500);
  });
  codeRow.append(codeText, copyCode);

  // Joining a friend's room by its code (or by pasting their link)
  const joinRow = el('div', 'mp-link mp-join');
  const joinInput = el('input');
  joinInput.placeholder = 'Room code';
  joinInput.setAttribute('aria-label', 'Room code to join');
  joinInput.autocapitalize = 'off';
  joinInput.spellcheck = false;
  keepKeys(joinInput);
  const joinBtn = el('button', null, 'Join');
  joinBtn.type = 'button';
  const joinError = el('p', 'mp-error');
  joinError.hidden = true;
  const tryJoin = () => {
    const err = onJoin(joinInput.value.trim());
    joinError.textContent = err || '';
    joinError.hidden = !err;
    if (!err) joinInput.value = '';
  };
  joinBtn.addEventListener('click', tryJoin);
  joinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryJoin(); });
  joinInput.addEventListener('input', () => { joinError.hidden = true; });
  joinRow.append(joinInput, joinBtn);
  const or = el('p', 'mp-or', 'or join a friend’s room');

  const list = el('ul', 'mp-players');
  const note = el('p', 'mp-note', 'Paintball: on foot, press P for the marker. Traffic and people on the street are your own for now.');
  const chatLog = el('div', 'mp-chat');
  const chatInput = el('input', 'mp-chat-input');
  chatInput.placeholder = 'Say something…';
  chatInput.maxLength = 200;
  keepKeys(chatInput);
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && chatInput.value.trim()) { onChat(chatInput.value.trim()); chatInput.value = ''; }
    if (e.key === 'Escape') chatInput.blur();
  });

  const start = el('button', 'mp-start', 'Start a room');
  start.type = 'button';
  start.addEventListener('click', () => onStart());
  const leave = el('button', 'mp-leave', 'Leave room');
  leave.type = 'button';
  leave.addEventListener('click', () => onLeave());

  panel.append(status, nameRow, start, or, joinRow, joinError, codeRow, linkRow, list, note, chatLog, chatInput, leave);
  const toasts = el('div', 'mp-toasts');
  root.append(panel, toggle, toasts);
  document.body.append(root);
  toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; });

  let inRoom = false;
  function setInRoom(on, link) {
    inRoom = on;
    for (const e of [start, or, joinRow]) e.hidden = on;
    if (on) joinError.hidden = true;
    for (const e of [codeRow, linkRow, list, note, chatLog, chatInput, leave]) e.hidden = !on;
    if (link) {
      linkText.value = link;
      try { codeText.value = new URL(link).searchParams.get('room') || ''; } catch { codeText.value = ''; }
    }
    toggle.textContent = on ? 'Room' : 'Play with friends';
  }
  setInRoom(false);

  return {
    open() { panel.hidden = false; },
    setInRoom,
    setStatus(text) { status.textContent = text; status.hidden = !text; },
    setPlayers(players, meId, ownerId) {
      list.replaceChildren(...players.map((p) => {
        const li = el('li');
        const dot = el('span', 'mp-dot');
        dot.style.background = p.color;
        li.append(dot, el('span', null, p.name + (p.id === meId ? ' (you)' : '') + (p.id === ownerId ? ' · host' : '') + (p.away ? ' · away' : '') + (p.tags ? ` · ${p.tags} tag${p.tags === 1 ? '' : 's'}` : '')));
        return li;
      }));
      toggle.textContent = inRoom ? `Room · ${players.length}` : 'Play with friends';
    },
    chat(name, text, color) {
      const line = el('div', 'mp-line');
      const who = el('b', null, name + ': ');
      who.style.color = color;
      line.append(who, el('span', null, text));
      chatLog.append(line);
      while (chatLog.children.length > 50) chatLog.firstChild.remove();
      chatLog.scrollTop = chatLog.scrollHeight;
      if (panel.hidden) this.toast(`${name}: ${text}`);
    },
    toast(text) {
      const t = el('div', 'mp-toast', text);
      toasts.append(t);
      setTimeout(() => t.classList.add('out'), 3500);
      setTimeout(() => t.remove(), 4000);
    }
  };
}
