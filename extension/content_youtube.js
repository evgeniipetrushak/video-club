/**
 * content_youtube.js — Content Script для youtube.com v1.5
 */

(function () {
  'use strict';

  let videoEl = null;
  let currentVideoId = null;
  let roomVideoId = '';
  let isControlling = false;
  let isHost = false;
  let inRoom = false;
  let syncTimer = null;
  let wasOnVideoPage = false; // отслеживаем переход со страницы видео

  function getVideoId() {
    return new URLSearchParams(window.location.search).get('v') || null;
  }

  function isVideoPage() {
    return window.location.pathname === '/watch' && !!getVideoId();
  }

  function getVideoTitle() {
    const el = document.querySelector('h1.ytd-watch-metadata yt-formatted-string')
      || document.querySelector('#title h1 yt-formatted-string')
      || document.querySelector('title');
    return el?.textContent?.trim()?.replace(' - YouTube', '') || '';
  }

  function findVideo() {
    return document.querySelector('video.html5-main-video')
      || document.querySelector('#movie_player video')
      || document.querySelector('video');
  }

  function sendToBg(msg) {
    try { chrome.runtime.sendMessage({ from: 'content', ...msg }); } catch {}
  }

  // ─── События видео (хост) ───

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

  // ─── Обнаружение видео и отслеживание ухода со страницы ───

  function checkForVideo() {
    const onVideoPage = isVideoPage();
    const vid = getVideoId();
    const video = findVideo();

    // Пользователь ушёл со страницы видео → сообщить background
    if (wasOnVideoPage && !onVideoPage && inRoom) {
      sendToBg({ action: 'left_video_page' });
    }
    wasOnVideoPage = onVideoPage;

    if (video) attachToVideo(video);

    if (vid && vid !== currentVideoId && video) {
      currentVideoId = vid;
      setTimeout(() => {
        sendToBg({
          action: 'video_detected',
          url: window.location.href,
          platform: 'youtube',
          videoId: vid,
          title: getVideoTitle(),
        });
      }, 1500);
    }
  }

  // YouTube SPA — URL меняется без перезагрузки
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
      if (msg.video?.platform === 'youtube' && msg.video?.url) {
        const targetId = new URL(msg.video.url).searchParams.get('v');
        if (targetId && targetId !== getVideoId()) {
          window.location.href = msg.video.url;
        }
      }
    }

    // Sync — ТОЛЬКО если зритель на правильном видео
    if (msg.type === 'apply_sync' && videoEl && !isHost) {
      const myVid = getVideoId();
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
      roomVideoId = msg.roomVideoId || '';
    }

    if (msg.type === 're_detect') {
      currentVideoId = null;
      setTimeout(checkForVideo, 500);
    }
  });

  // Начальное состояние
  chrome.runtime.sendMessage(
    { from: 'content', action: 'get_room_status' },
    (response) => {
      if (response) {
        inRoom = !!response.inRoom;
        isHost = !!response.isHost;
        roomVideoId = response.roomVideoId || '';
        if (isHost && inRoom) startHostSync();
      }
    }
  );

  wasOnVideoPage = isVideoPage();
})();
