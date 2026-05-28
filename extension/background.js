/**
 * background.js — Service Worker v3.3
 * YouTube + VK + Web. Persistent state, авто-реконнект, диагностика.
 */

const WS_URL = 'wss://watch.tun.today/ws';

let ws = null;
let reconnectTimer = null;
let syncAllowed = false;
let state = {
  connected: false,
  room: null,
  userName: '',
  viewerOnCorrectVideo: false,
  source: 'youtube',
};

const webTabIds = new Set();
const webActiveFrames = new Map();

// ─── Debug Log ───
const debugLog = [];
function dlog(msg) {
  const ts = new Date().toISOString().slice(11, 23);
  debugLog.push(ts + ' ' + msg);
  if (debugLog.length > 150) debugLog.shift();
  console.log(msg);
}

function getDebugDump() {
  return {
    ts: new Date().toISOString(),
    wsState: ws ? ['CONNECTING','OPEN','CLOSING','CLOSED'][ws.readyState] : 'null',
    connected: state.connected, source: state.source, syncAllowed,
    viewerOnCorrectVideo: state.viewerOnCorrectVideo, isHost: isHost(),
    roomCode: state.room?.code || null, userId: state.room?.userId || null,
    users: state.room?.users || [], video: state.room?.video || null,
    roomState: state.room?.state || null,
    webTabs: [...webTabIds], webFrames: Object.fromEntries(webActiveFrames),
    log: debugLog.slice(-60),
  };
}

// ─── Persistent State ───

function saveState() {
  const data = {
    roomCode: state.room?.code || null,
    userName: state.userName,
    source: state.source,
    userId: state.room?.userId || null,
  };
  chrome.storage.local.set({ syncState: data });
}

function clearSavedState() {
  chrome.storage.local.remove('syncState');
}

async function loadAndRestore() {
  return new Promise((resolve) => {
    chrome.storage.local.get('syncState', (result) => {
      const saved = result?.syncState;
      if (saved?.roomCode && saved?.userName) {
        state.userName = saved.userName;
        state.source = saved.source || 'youtube';
        // Создаём временный room для авто-реджойна
        state.room = { code: saved.roomCode, userId: saved.userId, users: [], video: null, state: { playing: false, time: 0 } };
        dlog('[restore] room=' + saved.roomCode + ' user=' + saved.userName + ' src=' + state.source);
      }
      resolve();
    });
  });
}

// ─── WebSocket ───

let isAutoRejoin = false;

function connectWS() {
  if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
  dlog('[ws] connecting...');
  try { ws = new WebSocket(WS_URL); } catch (e) { dlog('[ws] error: ' + e.message); scheduleReconnect(); return; }

  ws.onopen = () => {
    state.connected = true;
    clearTimeout(reconnectTimer);
    dlog('[ws] connected');
    notifyPanel({ type: 'ws_status', connected: true });
    if (state.room?.code) {
      const now = Date.now();
      if (!state._lastJoin || now - state._lastJoin > 5000) {
        state._lastJoin = now;
        isAutoRejoin = true;
        dlog('[ws] auto-rejoin ' + state.room.code);
        sendToServer({ type: 'join_room', code: state.room.code, name: state.userName });
      } else {
        dlog('[ws] auto-rejoin skipped (cooldown)');
      }
    }
  };

  ws.onclose = (ev) => {
    state.connected = false;
    dlog('[ws] closed code=' + ev.code);
    notifyPanel({ type: 'ws_status', connected: false });
    scheduleReconnect();
  };

  ws.onerror = () => { dlog('[ws] error'); };
  ws.onmessage = (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    handleServerMessage(msg);
  };
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connectWS, 3000);
}

function sendToServer(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify(msg)); return true; }
  dlog('[ws] send failed — not open');
  return false;
}

// ─── Tabs ───

const YT_URLS = ['*://www.youtube.com/*', '*://youtube.com/*'];
const VK_URLS = ['*://vk.com/*', '*://m.vk.com/*', '*://vkvideo.ru/*'];

function getTabUrls(source) {
  if (source === 'vk') return VK_URLS;
  if (source === 'youtube') return YT_URLS;
  return null;
}

async function sendToSourceTabs(msg, source) {
  source = source || state.source;
  if (source === 'web') {
    for (const tabId of webTabIds) {
      chrome.tabs.sendMessage(tabId, msg).catch(() => webTabIds.delete(tabId));
    }
    return;
  }
  try {
    const tabs = await chrome.tabs.query({ url: getTabUrls(source) });
    for (const tab of tabs) chrome.tabs.sendMessage(tab.id, msg).catch(() => {});
  } catch {}
}

// ─── Web injection ───

function isYtOrVk(url) { return /youtube\.com|vk\.com|vkvideo\.ru/.test(url || ''); }

async function injectWebScript(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content_web.js'] });
    webTabIds.add(tabId);
  } catch {}
}

async function injectWebIntoAllTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    let c = 0;
    for (const tab of tabs) {
      if (!tab.url || !tab.url.startsWith('http') || isYtOrVk(tab.url)) continue;
      injectWebScript(tab.id); c++;
    }
    dlog('[web] inject into ' + c + ' tabs');
    setTimeout(() => {
      chrome.tabs.query({}).then(ts => {
        for (const t of ts) {
          if (!t.url || !t.url.startsWith('http') || isYtOrVk(t.url)) continue;
          injectWebScript(t.id);
        }
      }).catch(() => {});
    }, 3000);
  } catch {}
}

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (state.source !== 'web' || !state.room) return;
  if (info.status !== 'complete') return;
  if (!tab.url || !tab.url.startsWith('http') || isYtOrVk(tab.url)) return;
  webActiveFrames.delete(tabId);
  injectWebScript(tabId);
  setTimeout(() => injectWebScript(tabId), 3000);
  setTimeout(() => injectWebScript(tabId), 6000);
});

// ─── Server messages ───

function handleServerMessage(msg) {
  switch (msg.type) {

    case 'room_created':
      state.room = { code: msg.code, userId: msg.userId, users: msg.users || [], video: null, state: { playing: false, time: 0 } };
      state.source = msg.source || 'youtube';
      dlog('[srv] room_created ' + msg.code + ' uid=' + msg.userId);
      saveState();
      notifyPanel(msg);
      notifyPanel({ type: 'source_set', source: state.source });
      sendToSourceTabs({ type: 're_detect' });
      if (state.source === 'web') injectWebIntoAllTabs();
      break;

    case 'room_joined':
      state.room = { code: msg.code, userId: msg.userId, users: msg.users || [], video: msg.video || null, state: msg.state || { playing: false, time: 0 } };
      state.source = msg.source || 'youtube';
      dlog('[srv] room_joined ' + msg.code + ' uid=' + msg.userId + ' src=' + state.source + ' autoRejoin=' + isAutoRejoin);
      saveState();
      notifyPanel(msg);
      notifyPanel({ type: 'source_set', source: state.source });
      if (state.source === 'web') injectWebIntoAllTabs();
      // Навигация только при ПЕРВОМ входе, не при авто-перезаходе
      if (msg.video?.url && !isHost() && !isAutoRejoin) {
        syncAllowed = false;
        navigateToVideo(msg.video);
      }
      isAutoRejoin = false;
      // Переобнаружить видео
      setTimeout(() => {
        sendToSourceTabs({ type: 're_detect' });
        dlog('[room_joined] re_detect sent to ' + (state.source === 'web' ? webTabIds.size : '?') + ' tabs');
      }, 2000);
      break;

    case 'user_joined':
    case 'user_left':
    case 'host_changed':
      if (state.room) state.room.users = msg.users;
      dlog('[srv] ' + msg.type + ' ' + JSON.stringify((msg.users||[]).map(u=>u.name+(u.isHost?'*':''))));
      notifyPanel(msg);
      break;

    case 'source_changed':
      state.source = msg.source;
      if (state.room) { state.room.video = null; state.room.state = { playing: false, time: 0 }; }
      state.viewerOnCorrectVideo = false; syncAllowed = false; webActiveFrames.clear();
      dlog('[srv] source_changed → ' + msg.source);
      saveState();
      notifyPanel(msg);
      if (state.source === 'web') injectWebIntoAllTabs();
      sendToSourceTabs({ type: 're_detect' });
      break;

    case 'video_loaded':
      if (state.room) { state.room.video = msg.video; state.room.state = msg.state; }
      dlog('[srv] video_loaded ' + (msg.video?.title||'').slice(0,40));
      notifyPanel(msg);
      if (!isHost()) {
        // Перепроверить через re_detect
        setTimeout(() => sendToSourceTabs({ type: 're_detect' }), 500);
        if (state.viewerOnCorrectVideo) {
          syncAllowed = false; webActiveFrames.clear();
          navigateToVideo(msg.video);
        } else {
          // Показать кнопку «Вернуться к просмотру»
          notifyPanel({ type: 'viewing_status', onCorrectVideo: false });
        }
      }
      break;

    case 'sync':
      if (state.room) state.room.state = { playing: msg.playing, time: msg.time };
      if (!isHost() && !syncAllowed) break;
      sendToSourceTabs({ type: 'apply_sync', playing: msg.playing, time: msg.time, roomVideoId: state.room?.video?.videoId || '' });
      break;

    case 'request_sync':
      sendToSourceTabs({ type: 'get_state' });
      break;

    case 'chat_message': notifyPanel(msg); break;

    case 'error':
      dlog('[srv] error: ' + msg.message);
      notifyPanel(msg);
      // Комната не найдена → очищаем
      if (msg.message && msg.message.includes('не найден')) {
        state.room = null;
        clearSavedState();
        notifyPanel({ type: 'room_left' });
      }
      break;
  }
}

// ─── Navigation ───

// ID вкладки зрителя для Web-режима (чтобы обновлять, а не создавать новую)
let webViewerTabId = null;

async function navigateToVideo(video) {
  if (!video?.url) return;
  const source = video.platform || state.source;
  dlog('[nav] ' + source + ' → ' + video.url.slice(0, 60));

  if (source === 'web') {
    try {
      // Если есть запомненная вкладка — обновляем её
      if (webViewerTabId) {
        try {
          await chrome.tabs.update(webViewerTabId, { url: video.url, active: true });
          return;
        } catch {
          // Вкладка могла быть закрыта
          webViewerTabId = null;
        }
      }
      // Ищем вкладку с таким же URL
      const allTabs = await chrome.tabs.query({});
      const existing = allTabs.find(t => t.url === video.url);
      if (existing) {
        webViewerTabId = existing.id;
        await chrome.tabs.update(existing.id, { active: true });
      } else {
        const tab = await chrome.tabs.create({ url: video.url, active: true });
        webViewerTabId = tab.id;
      }
    } catch (e) { dlog('[nav] error: ' + e.message); }
    return;
  }

  try {
    const tabs = await chrome.tabs.query({ url: getTabUrls(source) });
    if (tabs.length > 0) await chrome.tabs.update(tabs[0].id, { url: video.url, active: true });
    else await chrome.tabs.create({ url: video.url, active: true });
  } catch (e) { dlog('[nav] error: ' + e.message); }
}

// ─── Side Panel ───

const panelPorts = new Set();
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'side_panel') {
    panelPorts.add(port);
    port.onDisconnect.addListener(() => panelPorts.delete(port));
    port.postMessage({
      type: 'init_state', connected: state.connected, room: state.room,
      userName: state.userName, onCorrectVideo: state.viewerOnCorrectVideo, source: state.source,
    });
  }
});
function notifyPanel(msg) {
  panelPorts.forEach((p) => { try { p.postMessage(msg); } catch {} });
}

// ─── Tab close ───

chrome.tabs.onRemoved.addListener((tabId) => {
  webTabIds.delete(tabId); webActiveFrames.delete(tabId);
  if (tabId === webViewerTabId) webViewerTabId = null;
  if (state.room && !isHost()) {
    if (state.source === 'web') {
      if (webTabIds.size === 0) { state.viewerOnCorrectVideo = false; syncAllowed = false; notifyPanel({ type: 'viewing_status', onCorrectVideo: false }); }
    } else {
      chrome.tabs.query({ url: getTabUrls(state.source) }, (tabs) => {
        if (tabs.length === 0) { state.viewerOnCorrectVideo = false; syncAllowed = false; notifyPanel({ type: 'viewing_status', onCorrectVideo: false }); }
      });
    }
  }
});

// ─── Messages ───

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  if (msg.from === 'panel') {
    switch (msg.action) {
      case 'connect': connectWS(); break;
      case 'create_room':
        state.userName = msg.name;
        sendToServer({ type: 'create_room', name: msg.name });
        break;
      case 'join_room':
        state.userName = msg.name;
        sendToServer({ type: 'join_room', code: msg.code, name: msg.name });
        break;
      case 'send_chat': sendToServer({ type: 'chat', text: msg.text }); break;
      case 'leave_room':
        dlog('[panel] leave_room');
        state.room = null; state.viewerOnCorrectVideo = false; syncAllowed = false; webActiveFrames.clear();
        clearSavedState();
        if (ws) ws.close();
        break;
      case 'set_source':
        state.source = msg.source; webActiveFrames.clear();
        dlog('[panel] set_source → ' + msg.source);
        sendToServer({ type: 'set_source', source: msg.source });
        saveState();
        if (msg.source === 'web') injectWebIntoAllTabs();
        // Переобнаружить видео на вкладках нового источника (для хоста)
        sendToSourceTabs({ type: 're_detect' });
        break;
      case 'enable_web_mode': injectWebIntoAllTabs(); break;
      case 'return_to_video':
        if (state.room?.video?.url) { syncAllowed = false; navigateToVideo(state.room.video); }
        break;
      case 'get_state':
        sendResponse({ connected: state.connected, room: state.room, userName: state.userName,
          onCorrectVideo: state.viewerOnCorrectVideo, source: state.source });
        return true;
      case 'get_debug':
        sendResponse(getDebugDump());
        return true;
    }
  }

  // ─── Content Scripts ───
  const isContentMsg = msg.from === 'content' || msg.from === 'content_vk' || msg.from === 'content_web';
  const msgPlatform = msg.from === 'content_vk' ? 'vk' : msg.from === 'content_web' ? 'web' : 'youtube';

  if (msg.from === 'content_web' && sender?.tab?.id) webTabIds.add(sender.tab.id);

  if (isContentMsg) {
    switch (msg.action) {

      case 'playback_event': {
        if (!state.room || !isHost() || msgPlatform !== state.source) break;
        if (msgPlatform === 'web' && sender?.tab) {
          if (!sender.tab.active) break;
          const af = webActiveFrames.get(sender.tab.id);
          if (af !== undefined && sender.frameId !== af) break;
        }
        // Фильтр: игнорируем резкие прыжки назад (перезагрузка плеера/реклама)
        const t = msg.time || 0;
        const prevT = state.room.state?.time || 0;
        if (t < 2 && prevT > 5) break; // прыжок назад — игнорируем
        dlog('[playback] → server playing=' + msg.playing + ' t=' + t.toFixed(1));
        state.room.state = { playing: msg.playing, time: msg.time };
        sendToServer({ type: 'sync', playing: msg.playing, time: msg.time });
        break;
      }

      case 'video_detected': {
        if (msgPlatform !== state.source) break;

        let dUrl = msg.url, dTitle = msg.title, dVid = msg.videoId;
        if (msgPlatform === 'web' && sender?.tab) {
          // Принимаем video_detected ТОЛЬКО от активной вкладки (хост)
          if (state.room && isHost() && !sender.tab.active) break;

          dUrl = sender.tab.url || msg.url;
          dTitle = sender.tab.title || msg.title;
          dVid = sender.tab.url || msg.videoId;
          const tid = sender.tab.id;
          if (webActiveFrames.has(tid)) break;
          webActiveFrames.set(tid, sender.frameId);
          dlog('[cs] video_detected tab=' + tid + ' frame=' + sender.frameId + ' url=' + dUrl.slice(0,60));
        } else {
          dlog('[cs] video_detected ' + msgPlatform + ' vid=' + (msg.videoId||'').slice(0,30));
        }

        if (state.room && isHost()) {
          sendToServer({ type: 'load_video', url: dUrl, platform: msg.platform, title: dTitle, videoId: dVid });
          notifyPanel({ type: 'current_video', url: dUrl, platform: msg.platform, title: dTitle });
        }
        if (state.room && !isHost()) {
          const roomVid = state.room.video?.videoId;
          const ok = !!(roomVid && dVid === roomVid);
          dlog('[cs] viewer match=' + ok + ' room=' + (roomVid||'').slice(0,50) + ' det=' + (dVid||'').slice(0,50));
          state.viewerOnCorrectVideo = ok; syncAllowed = ok;
          notifyPanel({ type: 'viewing_status', onCorrectVideo: ok });
        }
        break;
      }

      case 'left_video_page':
        if (msgPlatform !== state.source) break;
        if (state.room && !isHost()) {
          dlog('[cs] left_video_page');
          state.viewerOnCorrectVideo = false; syncAllowed = false;
          notifyPanel({ type: 'viewing_status', onCorrectVideo: false });
        }
        break;

      case 'state_report': {
        if (msgPlatform === state.source) {
          if (msgPlatform === 'web' && sender?.tab?.id) {
            const af = webActiveFrames.get(sender.tab.id);
            if (af !== undefined && sender.frameId !== af) break;
          }
          sendToServer({ type: 'sync', playing: msg.playing, time: msg.time });
        }
        break;
      }

      case 'get_room_status':
        sendResponse({ inRoom: !!state.room, isHost: isHost(), roomVideoId: state.room?.video?.videoId || '' });
        return true;
    }
  }
});

function isHost() {
  return state.room && state.room.users.some(u => u.id === state.room.userId && u.isHost);
}

// ─── Startup ───

chrome.action.onClicked.addListener((tab) => { chrome.sidePanel.open({ tabId: tab.id }); });
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// Восстанавливаем состояние из хранилища и подключаемся
loadAndRestore().then(() => {
  connectWS();
  dlog('[bg] started' + (state.room?.code ? ' (restoring room ' + state.room.code + ')' : ''));
});
