/**
 * content_web.js — Content Script для произвольных сайтов v1.2
 * Поддержка iframe, защита от рекламных video, мягкий ре-инит.
 */

(function () {
  'use strict';

  // Мягкий ре-инит: если уже инжектирован — переопределяем видео
  if (window.__watchSyncWebInjected) {
    window.__watchSyncWebReDetect && window.__watchSyncWebReDetect();
    return;
  }
  window.__watchSyncWebInjected = true;

  let videoEl = null;
  let currentVideoId = null;
  let isControlling = false;
  let isHost = false;
  let inRoom = false;
  let syncTimer = null;

  function getTopUrl() {
    try { return window.top.location.href; } catch {}
    return location.href;
  }
  function getTopTitle() {
    try { return window.top.document.title; } catch {}
    return document.title || location.hostname;
  }

  function findVideo() {
    function searchShadow(root) {
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const v = el.shadowRoot.querySelector('video');
          if (v) return v;
          const deeper = searchShadow(el.shadowRoot);
          if (deeper) return deeper;
        }
      }
      return null;
    }
    const fromShadow = searchShadow(document);
    if (fromShadow) return fromShadow;

    // Выбираем видео с наибольшей длительностью (контент > реклама)
    const videos = document.querySelectorAll('video');
    let best = null;
    let bestScore = 0;
    for (const vid of videos) {
      const dur = vid.duration || 0;
      const w = vid.videoWidth || vid.offsetWidth || vid.clientWidth || 0;
      const h = vid.videoHeight || vid.offsetHeight || vid.clientHeight || 0;
      // Длинное видео (>60с) получает огромный бонус
      const score = (w * h) + (dur > 60 ? 10000000 : 0) + (dur > 10 ? 1000000 : 0);
      if (score > bestScore) { best = vid; bestScore = score; }
    }
    return best || videos[0] || null;
  }

  function sendToBg(msg) {
    try { chrome.runtime.sendMessage({ from: 'content_web', ...msg }); } catch {}
  }

  // ─── Events ───

  function onPlay() {
    if (isControlling || !inRoom || !isHost) return;
    if (videoEl.duration && videoEl.duration < 30) return; // реклама
    sendToBg({ action: 'playback_event', playing: true, time: videoEl.currentTime });
  }
  function onPause() {
    if (isControlling || !inRoom || !isHost) return;
    if (videoEl.duration && videoEl.duration < 30) return;
    sendToBg({ action: 'playback_event', playing: false, time: videoEl.currentTime });
  }
  function onSeeked() {
    if (isControlling || !inRoom || !isHost) return;
    if (videoEl.duration && videoEl.duration < 30) return;
    sendToBg({ action: 'playback_event', playing: !videoEl.paused, time: videoEl.currentTime });
  }

  function startHostSync() {
    stopHostSync();
    syncTimer = setInterval(() => {
      if (!videoEl || !inRoom || !isHost) return;
      if (videoEl.duration && videoEl.duration < 30) return; // не синхронизируем рекламу
      sendToBg({ action: 'playback_event', playing: !videoEl.paused, time: videoEl.currentTime });
    }, 5000);
  }
  function stopHostSync() { clearInterval(syncTimer); syncTimer = null; }

  function attachToVideo(video) {
    if (videoEl === video) return;
    detachFromVideo();
    videoEl = video;
    videoEl.addEventListener('play', onPlay);
    videoEl.addEventListener('pause', onPause);
    videoEl.addEventListener('seeked', onSeeked);
    console.log('[WatchSync Web] attached, dur=' + (video.duration||0).toFixed(0) + 's');
  }
  function detachFromVideo() {
    if (!videoEl) return;
    videoEl.removeEventListener('play', onPlay);
    videoEl.removeEventListener('pause', onPause);
    videoEl.removeEventListener('seeked', onSeeked);
    videoEl = null;
  }

  // ─── Detection ───

  function reDetect() {
    currentVideoId = null;
    detachFromVideo();
    checkForVideo(0);
    // Обновить состояние комнаты
    chrome.runtime.sendMessage({ from: 'content_web', action: 'get_room_status' }, (r) => {
      if (chrome.runtime.lastError || !r) return;
      inRoom = !!r.inRoom;
      isHost = !!r.isHost;
      if (isHost && inRoom) startHostSync();
      else stopHostSync();
    });
  }

  // Экспортируем для ре-инъекции
  window.__watchSyncWebReDetect = reDetect;

  function checkForVideo(retries) {
    retries = retries || 0;
    const video = findVideo();
    if (video) {
      attachToVideo(video);
      const vid = getTopUrl();
      if (vid !== currentVideoId) {
        currentVideoId = vid;
        setTimeout(() => {
          sendToBg({
            action: 'video_detected', url: getTopUrl(), platform: 'web',
            videoId: vid, title: getTopTitle(),
          });
        }, 1500);
      }
    } else if (retries < 20) {
      setTimeout(() => checkForVideo(retries + 1), 1000);
    }
  }

  // DOM observer
  const observer = new MutationObserver(() => {
    if (videoEl && document.contains(videoEl)) return;
    if (videoEl && !document.contains(videoEl)) { detachFromVideo(); currentVideoId = null; }
    const video = findVideo();
    if (video && video !== videoEl) checkForVideo(0);
  });
  observer.observe(document, { childList: true, subtree: true });

  setTimeout(() => checkForVideo(0), 1000);

  // ─── Messages ───

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'navigate_video') {
      if (window !== window.top) return;
      if (msg.video?.platform === 'web' && msg.video?.url && msg.video.url !== location.href) {
        window.location.href = msg.video.url;
      }
    }

    if (msg.type === 'apply_sync' && videoEl && !isHost) {
      isControlling = true;
      const drift = Math.abs(videoEl.currentTime - msg.time);
      if (drift > 2) videoEl.currentTime = msg.time;
      if (msg.playing && videoEl.paused) videoEl.play().catch(() => {});
      else if (!msg.playing && !videoEl.paused) videoEl.pause();
      setTimeout(() => { isControlling = false; }, 500);
    }

    if (msg.type === 'get_state' && videoEl) {
      sendToBg({ action: 'state_report', playing: !videoEl.paused, time: videoEl.currentTime });
    }

    if (msg.type === 'room_status') {
      inRoom = msg.inRoom;
      isHost = msg.isHost;
      if (isHost && inRoom) startHostSync();
      else stopHostSync();
    }

    if (msg.type === 're_detect') reDetect();
  });

  chrome.runtime.sendMessage({ from: 'content_web', action: 'get_room_status' }, (r) => {
    if (chrome.runtime.lastError || !r) return;
    inRoom = !!r.inRoom;
    isHost = !!r.isHost;
    if (isHost && inRoom) startHostSync();
  });

  // Keepalive: не даём Chrome убить Service Worker
  setInterval(() => {
    try { chrome.runtime.sendMessage({ from: 'content_web', action: 'keepalive' }); } catch {}
  }, 20000);
})();
