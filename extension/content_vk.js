/**
 * content_vk.js — Content Script для vk.com v1.0
 * Находит VK Video плеер, синхронизирует воспроизведение.
 */

(function () {
  'use strict';

  let videoEl = null;
  let currentVideoId = null;
  let isControlling = false;
  let isHost = false;
  let inRoom = false;
  let syncTimer = null;
  let wasOnVideoPage = false;

  // ─── Утилиты ───

  function getVkVideoId() {
    // Форматы URL:
    // vkvideo.ru/video-123456_789012
    // vk.com/video-123456_789012
    // vk.com/video?z=video-123456_789012
    // vk.com/clip-123456_789012
    const url = window.location.href;

    // Из параметра z
    const zMatch = url.match(/[?&]z=video(-?\d+_\d+)/);
    if (zMatch) return zMatch[1];

    // Из пути (vkvideo.ru/video-XXX_XXX или vk.com/video-XXX_XXX)
    const pathMatch = url.match(/\/(?:video|clip)(-?\d+_\d+)/);
    if (pathMatch) return pathMatch[1];

    return null;
  }

  function isVideoPage() {
    return !!getVkVideoId();
  }

  function getVideoTitle() {
    const el = document.querySelector('.VideoPageInfoRow__title')
      || document.querySelector('.video_box_title_text')
      || document.querySelector('[class*="VideoLayerInfo__title"]')
      || document.querySelector('[class*="VideoPageTitle"]')
      || document.querySelector('.mv_title')
      || document.querySelector('h1')
      || document.querySelector('title');
    let title = el?.textContent?.trim() || '';
    title = title.replace(/\s*[|–-]\s*(ВКонтакте|VK|VK Видео)\s*$/i, '');
    return title;
  }

  function findVideo() {
    // Сначала ищем в shadow roots (vkvideo.ru прячет плеер туда)
    const shadowHost = document.querySelector('.shadow-root-container')
      || document.querySelector('[class*="shadow-root"]');
    if (shadowHost?.shadowRoot) {
      const v = shadowHost.shadowRoot.querySelector('video');
      if (v) return v;
    }

    // Рекурсивный поиск по всем shadow roots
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

    // Прямой поиск в основном документе (fallback)
    const videos = document.querySelectorAll('video');
    for (const vid of videos) {
      if (vid.videoWidth > 200 || vid.offsetWidth > 200) return vid;
    }
    return videos[0] || null;
  }

  function getVideoUrl() {
    const vid = getVkVideoId();
    if (!vid) return window.location.href;
    // Используем vkvideo.ru как основной домен
    return `https://vkvideo.ru/video${vid}`;
  }

  function sendToBg(msg) {
    try { chrome.runtime.sendMessage({ from: 'content_vk', ...msg }); } catch {}
  }

  // ─── События видео ───

  function onPlay() {
    if (isControlling || !inRoom || !isHost) return;
    sendToBg({ action: 'playback_event', playing: true, time: videoEl.currentTime });
  }
  function onPause() {
    if (isControlling || !inRoom || !isHost) return;
    sendToBg({ action: 'playback_event', playing: false, time: videoEl.currentTime });
  }
  function onSeeked() {
    if (isControlling || !inRoom || !isHost) return;
    sendToBg({ action: 'playback_event', playing: !videoEl.paused, time: videoEl.currentTime });
  }

  function startHostSync() {
    stopHostSync();
    syncTimer = setInterval(() => {
      if (!videoEl || !inRoom || !isHost) return;
      sendToBg({ action: 'playback_event', playing: !videoEl.paused, time: videoEl.currentTime });
    }, 5000);
  }
  function stopHostSync() {
    clearInterval(syncTimer);
    syncTimer = null;
  }

  // ─── Привязка к видео ───

  function attachToVideo(video) {
    if (videoEl === video) return;
    detachFromVideo();
    videoEl = video;
    videoEl.addEventListener('play', onPlay);
    videoEl.addEventListener('pause', onPause);
    videoEl.addEventListener('seeked', onSeeked);
  }
  function detachFromVideo() {
    if (!videoEl) return;
    videoEl.removeEventListener('play', onPlay);
    videoEl.removeEventListener('pause', onPause);
    videoEl.removeEventListener('seeked', onSeeked);
    videoEl = null;
  }

  // ─── Обнаружение видео ───

  function checkForVideo() {
    const onVideoPage = isVideoPage();
    const vid = getVkVideoId();

    if (wasOnVideoPage && !onVideoPage && inRoom) {
      sendToBg({ action: 'left_video_page' });
    }
    wasOnVideoPage = onVideoPage;

    // VK подгружает плеер с задержкой — пробуем несколько раз
    findVideoWithRetry(vid);
  }

  function findVideoWithRetry(vid, attempt) {
    attempt = attempt || 0;
    const video = findVideo();

    if (video) {
      attachToVideo(video);
      if (vid && vid !== currentVideoId) {
        currentVideoId = vid;
        setTimeout(() => {
          sendToBg({
            action: 'video_detected',
            url: getVideoUrl(),
            platform: 'vk',
            videoId: vid,
            title: getVideoTitle(),
          });
        }, 1500);
      }
    } else if (vid && attempt < 10) {
      // VK плеер может ещё не загрузиться
      setTimeout(() => findVideoWithRetry(vid, attempt + 1), 1000);
    }
  }

  // VK SPA — URL меняется
  let lastUrl = location.href;
  const urlObserver = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      currentVideoId = null;
      setTimeout(checkForVideo, 800);
    }
  });
  urlObserver.observe(document.body, { childList: true, subtree: true });

  setTimeout(checkForVideo, 2000);

  // ─── Сообщения от background ───

  chrome.runtime.onMessage.addListener((msg) => {

    if (msg.type === 'navigate_video') {
      if (msg.video?.platform === 'vk' && msg.video?.url) {
        const targetId = getVkVideoIdFromUrl(msg.video.url);
        const myId = getVkVideoId();
        if (targetId && targetId !== myId) {
          window.location.href = msg.video.url;
        }
      }
    }

    if (msg.type === 'apply_sync' && videoEl && !isHost) {
      const myVid = getVkVideoId();
      if (msg.roomVideoId && myVid !== msg.roomVideoId) return;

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

    if (msg.type === 'set_room_video_id') {
      // roomVideoId for VK — not used currently but keep for future
    }

    if (msg.type === 're_detect') {
      currentVideoId = null;
      setTimeout(checkForVideo, 500);
    }
  });

  function getVkVideoIdFromUrl(url) {
    const zMatch = url.match(/[?&]z=video(-?\d+_\d+)/);
    if (zMatch) return zMatch[1];
    const pathMatch = url.match(/\/(?:video|clip)(-?\d+_\d+)/);
    if (pathMatch) return pathMatch[1];
    return null;
  }

  // Начальное состояние
  chrome.runtime.sendMessage(
    { from: 'content_vk', action: 'get_room_status' },
    (response) => {
      if (response) {
        inRoom = !!response.inRoom;
        isHost = !!response.isHost;
        if (isHost && inRoom) startHostSync();
      }
    }
  );

  wasOnVideoPage = isVideoPage();
})();
