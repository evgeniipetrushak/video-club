/**
 * side_panel.js — v5.0
 * Video Club. YouTube + VK + Web. i18n (RU/EN/ES), presets, timeframes, logs.
 */

const $ = (id) => document.getElementById(id);

// ─── i18n ───

const LANGS = {
  ru: {
    connecting: 'Подключение...',
    connected: 'Подключено',
    your_name: 'Твоё имя',
    enter_name: 'Введи имя',
    create_room: 'Создать комнату',
    or: 'или',
    room_code: 'Код комнаты',
    join: 'Войти',
    click_to_copy: 'Нажмите чтобы скопировать',
    copied: '✓ Скопировано',
    leave: 'Выйти',
    now_playing: 'Сейчас играет',
    nothing_playing: 'Ничего не воспроизводится',
    open_youtube_hint: 'Откройте YouTube и начните смотреть видео',
    open_source_hint: (s) => 'Откройте ' + s + ' и начните смотреть видео',
    return_to_video: '▶ Вернуться к просмотру',
    allow_web_mode: '🌐 Разрешить режим Web',
    members: 'Участники',
    chat: 'Чат',
    logs: 'ЛОГИ',
    copy_debug_logs: 'Скопировать логи диагностики',
    message_placeholder: 'Сообщение...',
    preset_pause: 'Поставь на паузу',
    preset_play: 'Включай',
    preset_wait: 'Подожди',
    preset_not_synced: 'Не синхронизировалось',
    preset_not_working: 'Не работает',
    preset_laugh: '😂😂😂',
    source_label: (s) => s === 'vk' ? 'VK Видео' : s === 'web' ? 'Web' : 'YouTube',
    sys_joined: (name) => name + ' присоединился',
    sys_left: (name) => name + ' вышел',
    sys_new_host: (name) => name + ' теперь хост',
    sys_new_video: (title) => 'Новое видео: ' + title,
    sys_source: (label) => 'Источник: ' + label,
    watching_other: 'Вы смотрите другое видео',
    logs_copied: 'Логи скопированы',
    logs_error: 'Не удалось получить логи',
    copy_error: 'Ошибка копирования',
    room_not_found: 'не найден',
  },
  en: {
    connecting: 'Connecting...',
    connected: 'Connected',
    your_name: 'Your name',
    enter_name: 'Enter name',
    create_room: 'Create room',
    or: 'or',
    room_code: 'Room code',
    join: 'Join',
    click_to_copy: 'Click to copy',
    copied: '✓ Copied',
    leave: 'Leave',
    now_playing: 'Now playing',
    nothing_playing: 'Nothing is playing',
    open_youtube_hint: 'Open YouTube and start watching a video',
    open_source_hint: (s) => 'Open ' + s + ' and start watching a video',
    return_to_video: '▶ Return to video',
    allow_web_mode: '🌐 Allow Web mode',
    members: 'Members',
    chat: 'Chat',
    logs: 'LOGS',
    copy_debug_logs: 'Copy debug logs',
    message_placeholder: 'Message...',
    preset_pause: 'Pause it',
    preset_play: 'Play it',
    preset_wait: 'Wait',
    preset_not_synced: 'Not synced',
    preset_not_working: 'Not working',
    preset_laugh: '😂😂😂',
    source_label: (s) => s === 'vk' ? 'VK Video' : s === 'web' ? 'Web' : 'YouTube',
    sys_joined: (name) => name + ' joined',
    sys_left: (name) => name + ' left',
    sys_new_host: (name) => name + ' is now the host',
    sys_new_video: (title) => 'New video: ' + title,
    sys_source: (label) => 'Source: ' + label,
    watching_other: 'You are watching a different video',
    logs_copied: 'Logs copied',
    logs_error: 'Failed to get logs',
    copy_error: 'Copy error',
    room_not_found: 'not found',
  },
  es: {
    connecting: 'Conectando...',
    connected: 'Conectado',
    your_name: 'Tu nombre',
    enter_name: 'Introduce tu nombre',
    create_room: 'Crear sala',
    or: 'o',
    room_code: 'Código de sala',
    join: 'Entrar',
    click_to_copy: 'Haz clic para copiar',
    copied: '✓ Copiado',
    leave: 'Salir',
    now_playing: 'Reproduciendo',
    nothing_playing: 'Nada en reproducción',
    open_youtube_hint: 'Abre YouTube y empieza a ver un vídeo',
    open_source_hint: (s) => 'Abre ' + s + ' y empieza a ver un vídeo',
    return_to_video: '▶ Volver al vídeo',
    allow_web_mode: '🌐 Permitir modo Web',
    members: 'Participantes',
    chat: 'Chat',
    logs: 'LOGS',
    copy_debug_logs: 'Copiar registros de depuración',
    message_placeholder: 'Mensaje...',
    preset_pause: 'Pausa',
    preset_play: 'Reproducir',
    preset_wait: 'Espera',
    preset_not_synced: 'No sincronizado',
    preset_not_working: 'No funciona',
    preset_laugh: '😂😂😂',
    source_label: (s) => s === 'vk' ? 'VK Vídeo' : s === 'web' ? 'Web' : 'YouTube',
    sys_joined: (name) => name + ' se unió',
    sys_left: (name) => name + ' salió',
    sys_new_host: (name) => name + ' ahora es el anfitrión',
    sys_new_video: (title) => 'Nuevo vídeo: ' + title,
    sys_source: (label) => 'Fuente: ' + label,
    watching_other: 'Estás viendo otro vídeo',
    logs_copied: 'Registros copiados',
    logs_error: 'Error al obtener registros',
    copy_error: 'Error al copiar',
    room_not_found: 'not found',
  },
};

const PRESET_KEYS = ['pause', 'play', 'wait', 'not_synced', 'not_working', 'laugh'];

let currentLang = 'ru';

function t(key) {
  return LANGS[currentLang]?.[key] || LANGS.ru[key] || key;
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    const val = t(key);
    if (typeof val === 'string') el.textContent = val;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.getAttribute('data-i18n-placeholder'));
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = t(el.getAttribute('data-i18n-title'));
  });
  // Presets
  document.querySelectorAll('.preset[data-preset-key]').forEach(btn => {
    const key = 'preset_' + btn.getAttribute('data-preset-key');
    btn.textContent = t(key);
    btn.dataset.text = t(key);
  });
  // Update dynamic hints
  if (!roomCode) return;
  if (!nowTitle.textContent || nowTitle.textContent === LANGS.ru.nothing_playing ||
      nowTitle.textContent === LANGS.en.nothing_playing || nowTitle.textContent === LANGS.es.nothing_playing) {
    nowTitle.textContent = t('nothing_playing');
    const sl = LANGS[currentLang].source_label;
    nowHint.textContent = LANGS[currentLang].open_source_hint(sl(currentSource));
  }
  if (!onCorrectVideo && !isHost) {
    nowHint.textContent = t('watching_other');
  }
}

function setLang(lang) {
  if (!LANGS[lang]) return;
  currentLang = lang;
  document.querySelectorAll('.lang-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.lang === lang);
  });
  chrome.storage.local.set({ lang });
  applyI18n();
  // Re-apply WS status so applyI18n doesn't overwrite it
  const connected = wsStatus.classList.contains('connected');
  wsStatus.querySelector('.label').textContent = connected ? t('connected') : t('connecting');
}

// ─── State ───

let userId = null;
let isHost = false;
let roomCode = null;
let onCorrectVideo = true;
let currentSource = 'youtube';

const screenLobby = $('screen-lobby');
const screenRoom = $('screen-room');
const inputName = $('input-name');
const inputCode = $('input-code');
const btnCreate = $('btn-create');
const btnJoin = $('btn-join');
const wsStatus = $('ws-status');
const roomCodeEl = $('room-code');
const usersList = $('users-list');
const chatBox = $('chat-box');
const inputChat = $('input-chat');
const nowTitle = $('now-title');
const nowHint = $('now-hint');
const nowTime = $('now-time');
const nowPlaying = $('now-playing');
const btnReturnVideo = $('btn-return-video');
const btnWebPermission = $('btn-web-permission');
const sourceSelector = $('source-selector');
const btnSrcYoutube = $('btn-src-youtube');
const btnSrcVk = $('btn-src-vk');
const btnSrcWeb = $('btn-src-web');

// ─── Port ───
let port = null;
function connectPort() {
  port = chrome.runtime.connect({ name: 'side_panel' });
  port.onMessage.addListener(handleMessage);
  port.onDisconnect.addListener(() => setTimeout(connectPort, 500));
}
connectPort();

// ─── Init ───
chrome.storage.local.get(['userName', 'lang'], (data) => {
  if (data.userName) inputName.value = data.userName;
  if (data.lang && LANGS[data.lang]) setLang(data.lang);
  updateButtons();
});
chrome.runtime.sendMessage({ from: 'panel', action: 'connect' });

// ─── Lang switcher ───
document.querySelectorAll('.lang-btn').forEach(btn => {
  btn.addEventListener('click', () => setLang(btn.dataset.lang));
});

// ─── Polling fallback ───
let pollTimer = null;
function startPolling() {
  stopPolling();
  let attempts = 0;
  pollTimer = setInterval(() => {
    if (++attempts > 20) { stopPolling(); return; }
    chrome.runtime.sendMessage({ from: 'panel', action: 'get_state' }, (resp) => {
      if (chrome.runtime.lastError) return;
      if (resp?.room && !roomCode) {
        enterRoom(resp.room);
        if (resp.source) setSourceUI(resp.source);
        if (resp.onCorrectVideo !== undefined) updateViewingStatus(resp.onCorrectVideo);
        stopPolling();
      }
    });
  }, 500);
}
function stopPolling() { clearInterval(pollTimer); pollTimer = null; }

// ─── Web permissions ───
async function hasWebPermission() {
  try { return await chrome.permissions.contains({ origins: ['<all_urls>'] }); } catch { return false; }
}
async function requestWebPermission() {
  try { return await chrome.permissions.request({ origins: ['<all_urls>'] }); } catch { return false; }
}
async function ensureWebPermissionAndInject() {
  const has = await hasWebPermission();
  if (has) {
    btnWebPermission.style.display = 'none';
    chrome.runtime.sendMessage({ from: 'panel', action: 'enable_web_mode' });
    return true;
  }
  btnWebPermission.style.display = 'block';
  return false;
}

// ─── Utilities ───

function fmtTime(sec) {
  if (!sec || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function nowHHMM() {
  const d = new Date();
  return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
}

// ─── Messages ───

function handleMessage(msg) {
  switch (msg.type) {

    case 'init_state':
      setWsStatus(msg.connected);
      if (msg.room) {
        enterRoom(msg.room);
        updateViewingStatus(msg.onCorrectVideo !== false);
        onSyncUpdate(msg.room.state);
      }
      if (msg.source) setSourceUI(msg.source);
      if (msg.source === 'web' && msg.room && !isHost) ensureWebPermissionAndInject();
      break;

    case 'ws_status': setWsStatus(msg.connected); break;

    case 'room_created':
    case 'room_joined':
      stopPolling();
      enterRoom(msg);
      if (msg.source) setSourceUI(msg.source);
      if (msg.source === 'web' && !isHost) ensureWebPermissionAndInject();
      break;

    case 'room_left': showLobby(); break;

    case 'source_set':
    case 'source_changed':
      setSourceUI(msg.source);
      if (msg.type === 'source_changed') {
        const label = LANGS[currentLang].source_label(msg.source);
        addSystemMsg(LANGS[currentLang].sys_source(label), label, msg.source);
        setNowPlaying(t('nothing_playing'), '');
        updateViewingStatus(false);
        if (msg.source === 'web' && !isHost) ensureWebPermissionAndInject();
      }
      if (msg.source !== 'web') btnWebPermission.style.display = 'none';
      break;

    case 'user_joined':
      addSystemMsg(LANGS[currentLang].sys_joined(msg.userName));
      renderUsers(msg.users);
      break;

    case 'user_left':
      addSystemMsg(LANGS[currentLang].sys_left(msg.userName));
      renderUsers(msg.users);
      break;

    case 'host_changed': {
      const h = msg.users.find(u => u.isHost);
      addSystemMsg(LANGS[currentLang].sys_new_host(h?.name || '?'));
      renderUsers(msg.users);
      isHost = msg.users.some(u => u.id === userId && u.isHost);
      sourceSelector.style.display = isHost ? 'flex' : 'none';
      if (isHost) btnWebPermission.style.display = 'none';
      break;
    }

    case 'video_loaded':
      if (msg.video) {
        setNowPlaying(msg.video.title || msg.video.url, msg.video.platform);
        addSystemMsg(LANGS[currentLang].sys_new_video(msg.video.title || msg.video.url));
      }
      break;

    case 'current_video':
      setNowPlaying(msg.title || msg.url, msg.platform);
      break;

    case 'viewing_status':
      updateViewingStatus(msg.onCorrectVideo);
      break;

    case 'chat_message':
      addChatMsg(msg.userName, msg.text, msg.timestamp);
      break;

    case 'error':
      if (msg.message && msg.message.includes('не найден')) showLobby();
      if (roomCode) addSystemMsg(msg.message || 'Error');
      break;
  }
}

// ─── UI ───

function setWsStatus(connected) {
  wsStatus.className = connected ? 'status-dot connected' : 'status-dot';
  wsStatus.querySelector('.label').textContent = connected ? t('connected') : t('connecting');
  updateButtons();
}

function updateButtons() {
  const hasName = inputName.value.trim().length > 0;
  const connected = wsStatus.classList.contains('connected');
  btnCreate.disabled = !hasName || !connected;
  btnJoin.disabled = !hasName || !connected || inputCode.value.trim().length < 4;
}

function showScreen(s) {
  screenLobby.classList.remove('active');
  screenRoom.classList.remove('active');
  s.classList.add('active');
}

function showLobby() {
  userId = null; isHost = false; roomCode = null;
  onCorrectVideo = true; currentSource = 'youtube';
  stopPolling();
  showScreen(screenLobby);
  chatBox.innerHTML = '';
  usersList.innerHTML = '';
  setNowPlaying(t('nothing_playing'), '');
  nowTime.textContent = '';
  btnReturnVideo.style.display = 'none';
  btnWebPermission.style.display = 'none';
  nowPlaying.classList.remove('out-of-sync');
  sourceSelector.style.display = 'none';
}

function enterRoom(data) {
  userId = data.userId || userId;
  roomCode = data.code;
  roomCodeEl.textContent = data.code;
  const users = data.users || [];
  renderUsers(users);
  isHost = users.some(u => u.id === userId && u.isHost);
  if (data.video) setNowPlaying(data.video.title || data.video.url, data.video.platform);
  sourceSelector.style.display = isHost ? 'flex' : 'none';
  chrome.storage.local.set({ userName: inputName.value.trim() });
  showScreen(screenRoom);
  notifyContentScript();
}

function getSourceLabel(source) {
  return LANGS[currentLang].source_label(source);
}

function setSourceUI(source) {
  currentSource = source;
  btnSrcYoutube.classList.toggle('active', source === 'youtube');
  btnSrcVk.classList.toggle('active', source === 'vk');
  btnSrcWeb.classList.toggle('active', source === 'web');
  if (!nowTitle.textContent || nowTitle.textContent === t('nothing_playing') ||
      nowTitle.textContent === LANGS.ru.nothing_playing ||
      nowTitle.textContent === LANGS.en.nothing_playing ||
      nowTitle.textContent === LANGS.es.nothing_playing) {
    nowHint.textContent = LANGS[currentLang].open_source_hint(getSourceLabel(source));
  }
}

function setNowPlaying(title, platform) {
  const isNothingPlaying = !title || title === t('nothing_playing') ||
    title === LANGS.ru.nothing_playing || title === LANGS.en.nothing_playing || title === LANGS.es.nothing_playing;
  nowTitle.textContent = isNothingPlaying ? t('nothing_playing') : title;
  nowHint.textContent = platform ? getSourceLabel(platform) : LANGS[currentLang].open_source_hint(getSourceLabel(currentSource));
}

function updateViewingStatus(isOnCorrect) {
  onCorrectVideo = isOnCorrect;
  if (isHost) {
    btnReturnVideo.style.display = 'none';
    nowPlaying.classList.remove('out-of-sync');
    return;
  }
  if (onCorrectVideo) {
    btnReturnVideo.style.display = 'none';
    nowPlaying.classList.remove('out-of-sync');
  } else {
    btnReturnVideo.style.display = 'block';
    nowPlaying.classList.add('out-of-sync');
    nowHint.textContent = t('watching_other');
  }
}

function renderUsers(users) {
  usersList.innerHTML = '';
  users.forEach((u) => {
    const tag = document.createElement('div');
    tag.className = 'user-tag' + (u.isHost ? ' host' : '');
    tag.innerHTML = (u.isHost ? '<span class="crown">👑</span> ' : '') + escHtml(u.name);
    usersList.appendChild(tag);
  });
  isHost = users.some(u => u.id === userId && u.isHost);
  sourceSelector.style.display = isHost ? 'flex' : 'none';
  notifyContentScript();
}

function addChatMsg(author, text, timestamp) {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  const time = timestamp ? new Date(timestamp) : new Date();
  const hh = (time.getHours() < 10 ? '0' : '') + time.getHours();
  const mm = (time.getMinutes() < 10 ? '0' : '') + time.getMinutes();
  div.innerHTML = `<span class="time">${hh}:${mm}</span><span class="body"><span class="author">${escHtml(author)}</span> ${escHtml(text)}</span>`;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function addSystemMsg(text, highlight, highlightSource) {
  const div = document.createElement('div');
  div.className = 'chat-msg system';
  const hhmm = nowHHMM();
  div.innerHTML = `<span class="time">${hhmm}</span><span class="body">${escHtml(text)}</span>`;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function escHtml(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

function notifyContentScript() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.id) {
      chrome.tabs.sendMessage(tabs[0].id, { type: 'room_status', inRoom: !!roomCode, isHost }).catch(() => {});
    }
  });
}

// ─── Timeframe interpolation (every second) ───
let lastSyncTime = 0;
let lastSyncAt = 0;
let lastSyncPlaying = false;

function onSyncUpdate(roomState) {
  if (!roomState) return;
  lastSyncTime = roomState.time || 0;
  lastSyncAt = Date.now();
  lastSyncPlaying = !!roomState.playing;
}

setInterval(() => {
  if (!roomCode) { nowTime.textContent = ''; return; }
  let t = lastSyncTime;
  if (lastSyncPlaying && lastSyncAt > 0) {
    t += (Date.now() - lastSyncAt) / 1000;
  }
  nowTime.textContent = t > 0 ? fmtTime(t) : '';
}, 1000);

// Every 3 seconds — pull real time from background
setInterval(() => {
  if (!roomCode) return;
  chrome.runtime.sendMessage({ from: 'panel', action: 'get_state' }, (resp) => {
    if (chrome.runtime.lastError || !resp?.room?.state) return;
    onSyncUpdate(resp.room.state);
  });
}, 3000);

// ─── Events ───

inputName.addEventListener('input', updateButtons);
inputCode.addEventListener('input', updateButtons);

btnCreate.addEventListener('click', () => {
  const name = inputName.value.trim();
  if (!name) return;
  chrome.runtime.sendMessage({ from: 'panel', action: 'create_room', name });
  startPolling();
});

btnJoin.addEventListener('click', () => {
  const name = inputName.value.trim();
  const code = inputCode.value.trim().toUpperCase();
  if (!name || !code) return;
  chrome.runtime.sendMessage({ from: 'panel', action: 'join_room', name, code });
  startPolling();
});

roomCodeEl.addEventListener('click', () => {
  if (!roomCode) return;
  navigator.clipboard.writeText(roomCode).then(() => {
    roomCodeEl.classList.add('copied');
    const orig = roomCodeEl.textContent;
    roomCodeEl.textContent = t('copied');
    setTimeout(() => { roomCodeEl.textContent = orig; roomCodeEl.classList.remove('copied'); }, 1500);
  });
});

$('btn-leave').addEventListener('click', () => {
  chrome.runtime.sendMessage({ from: 'panel', action: 'leave_room' });
  showLobby();
});

// ─── LOGS ───
$('btn-logs').addEventListener('click', () => {
  chrome.runtime.sendMessage({ from: 'panel', action: 'get_debug' }, (dump) => {
    if (chrome.runtime.lastError || !dump) { addSystemMsg(t('logs_error')); return; }
    const lines = [
      '=== VIDEO CLUB DEBUG ===',
      'Time: ' + dump.ts,
      'WS: ' + dump.wsState + ' connected=' + dump.connected,
      'Source: ' + dump.source,
      'Room: ' + (dump.roomCode || 'none') + ' userId=' + (dump.userId || '-'),
      'IsHost: ' + dump.isHost,
      'SyncAllowed: ' + dump.syncAllowed,
      'ViewerOnCorrect: ' + dump.viewerOnCorrectVideo,
      'Video: ' + JSON.stringify(dump.video),
      'RoomState: ' + JSON.stringify(dump.roomState),
      'Users: ' + JSON.stringify(dump.users),
      'WebTabs: ' + JSON.stringify(dump.webTabs),
      'WebFrames: ' + JSON.stringify(dump.webFrames),
      '', '=== LOG ===', ...dump.log,
    ];
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      addSystemMsg(t('logs_copied'));
    }).catch(() => { addSystemMsg(t('copy_error')); });
  });
});

// ─── Source selector ───

btnSrcYoutube.addEventListener('click', () => {
  if (currentSource === 'youtube') return;
  chrome.runtime.sendMessage({ from: 'panel', action: 'set_source', source: 'youtube' });
  setSourceUI('youtube');
  addSystemMsg(LANGS[currentLang].sys_source('YouTube'), 'YouTube', 'youtube');
});

btnSrcVk.addEventListener('click', () => {
  if (currentSource === 'vk') return;
  chrome.runtime.sendMessage({ from: 'panel', action: 'set_source', source: 'vk' });
  setSourceUI('vk');
  addSystemMsg(LANGS[currentLang].sys_source(getSourceLabel('vk')), 'VK', 'vk');
});

btnSrcWeb.addEventListener('click', async () => {
  if (currentSource === 'web') return;
  const has = await hasWebPermission();
  if (!has) {
    const granted = await requestWebPermission();
    if (!granted) return;
  }
  chrome.runtime.sendMessage({ from: 'panel', action: 'set_source', source: 'web' });
  setSourceUI('web');
  addSystemMsg(LANGS[currentLang].sys_source('Web'), 'Web', 'web');
});

btnWebPermission.addEventListener('click', async () => {
  const granted = await requestWebPermission();
  if (granted) {
    btnWebPermission.style.display = 'none';
    chrome.runtime.sendMessage({ from: 'panel', action: 'enable_web_mode' });
    chrome.runtime.sendMessage({ from: 'panel', action: 'return_to_video' });
  }
});

btnReturnVideo.addEventListener('click', () => {
  chrome.runtime.sendMessage({ from: 'panel', action: 'return_to_video' });
  updateViewingStatus(true);
});

// ─── Chat presets ───

document.querySelectorAll('.preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    const text = btn.dataset.text;
    if (text) {
      chrome.runtime.sendMessage({ from: 'panel', action: 'send_chat', text });
    }
  });
});

// ─── Chat input ───
inputChat.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
$('btn-send').addEventListener('click', sendChat);

function sendChat() {
  const text = inputChat.value.trim();
  if (!text) return;
  chrome.runtime.sendMessage({ from: 'panel', action: 'send_chat', text });
  inputChat.value = '';
}

inputCode.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !btnJoin.disabled) btnJoin.click();
});

// ─── Keepalive ───
setInterval(() => {
  chrome.runtime.sendMessage({ from: 'panel', action: 'keepalive' }).catch(() => {});
}, 20000);
