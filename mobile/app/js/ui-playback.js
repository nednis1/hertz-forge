/* ============================================================
   Hertz Forge — mobile UI playback, queue & wake lock
   ============================================================ */
(function (global) {
  'use strict';

  var M = global.HFModel;
  var U = global.HFUI = global.HFUI || {};

  var updateTimer = 0;
  var pendingUpdate = -1;
  var wakeLock = null;
  var lastMediaKey = '';
  var lastNativeKey = '';

  /* ── native Android Foreground Service bridge ────────────── */

  function syncAndroidPlayback() {
    var bridge = global.AndroidBridge;
    if (!bridge || typeof bridge.setPlaybackState !== 'function') return;
    var state = U.state;
    var active = !!(state.play && !state.paused);
    var title = 'Hertz Forge';
    var subtitle = '';

    if (active) {
      var pl = state.playlists[state.play.pi];
      if (pl) {
        var ri = state.active.pi === state.play.pi ? state.active.ri : -1;
        var row = ri >= 0 ? pl.rows[ri] : null;
        title = row ? (row.name || ('Row ' + (ri + 1))) : pl.name;
        subtitle = row ? (pl.name + ' · ' + U.rowSummary(row)) : pl.name;
      }
    }

    var key = (active ? '1' : '0') + '\n' + title + '\n' + subtitle;
    if (key === lastNativeKey) return;
    lastNativeKey = key;
    try {
      bridge.setPlaybackState(active, title, subtitle);
    } catch (e) {
      /* native bridge call is optional */
    }
  }

  function syncAndroidKeepScreen() {
    var bridge = global.AndroidBridge;
    if (!bridge || typeof bridge.setKeepScreenOn !== 'function') return;
    try {
      bridge.setKeepScreenOn(U.state.keepScreenOn !== false);
    } catch (e) { /* ignore */ }
  }

  /* ── media session (lock-screen / headphone controls) ────── */

  function setMediaHandler(action, fn) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler(action, fn);
    } catch (e) {
      /* browser does not support this Media Session action */
    }
  }

  function bindMediaSession() {
    if (!('mediaSession' in navigator)) return;
    setMediaHandler('play', function () {
      if (U.state.play) {
        if (U.state.paused) togglePause();
      } else {
        onPlayAll();
      }
    });
    setMediaHandler('pause', function () {
      if (U.state.play && !U.state.paused) togglePause();
    });
    setMediaHandler('stop', function () {
      if (U.state.play) stopPlayback(false);
    });
    syncMediaSession();
  }

  function syncMediaSession() {
    syncAndroidPlayback();
    if (!('mediaSession' in navigator)) return;
    var ms = navigator.mediaSession;
    var state = U.state;

    if (!state.play) {
      ms.playbackState = 'none';
      if (lastMediaKey !== '') {
        lastMediaKey = '';
        try { ms.metadata = null; } catch (e) { /* ignore */ }
      }
      setMediaHandler('previoustrack', null);
      setMediaHandler('nexttrack', null);
      return;
    }

    ms.playbackState = state.paused ? 'paused' : 'playing';
    setMediaHandler('previoustrack', canStep(-1) ? function () { stepPlaylist(-1); } : null);
    setMediaHandler('nexttrack', canStep(1) ? function () { stepPlaylist(1); } : null);

    var pl = state.playlists[state.play.pi];
    if (!pl) return;
    var ri = state.active.pi === state.play.pi ? state.active.ri : -1;
    var row = ri >= 0 ? pl.rows[ri] : null;
    var title = row ? (row.name || ('Row ' + (ri + 1))) : pl.name;
    var artist = row ? (pl.name + ' · ' + U.rowSummary(row)) : pl.name;
    var key = title + '\n' + artist;

    if (key !== lastMediaKey && typeof global.MediaMetadata === 'function') {
      lastMediaKey = key;
      try {
        ms.metadata = new global.MediaMetadata({
          title: title,
          artist: artist,
          album: 'Hertz Forge',
          artwork: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      } catch (e) {
        /* MediaMetadata construction is optional */
      }
    }
  }

  /* ── engine payloads ─────────────────────────────────────── */

  function engineRows(pl) {
    return pl.rows.map(function (r) {
      return {
        included: r.included !== false,
        duration: r.duration,
        binaural_on: r.binaural_on,
        bi_carrier: r.bi_carrier,
        bi_wave: r.bi_wave,
        bi_bw: r.bi_bw,
        bi_left_amp: r.bi_left_amp,
        bi_right_amp: r.bi_right_amp,
        left: Object.assign({}, r.left),
        right: Object.assign({}, r.right)
      };
    });
  }

  function engineOpts(pl) {
    return {
      loop: !!pl.row_loop,
      shuffle: !!pl.row_shuffle,
      playRows: pl.play_rows | 0,
      seed: pl.seed || 12345
    };
  }

  /* Throttled so slider drags don't flood the audio thread. */
  function pushUpdate(pi) {
    var state = U.state;
    if (!state.play || state.play.pi !== pi) return;
    pendingUpdate = pi;
    if (updateTimer) return;
    updateTimer = setTimeout(function () {
      updateTimer = 0;
      var target = pendingUpdate;
      pendingUpdate = -1;
      var pl = U.state.playlists[target];
      if (!pl || !U.state.play || U.state.play.pi !== target) return;
      U.player.update(engineRows(pl), engineOpts(pl));
    }, 60);
  }

  /* ── playback ────────────────────────────────────────────── */

  function buildQueue() {
    var state = U.state;
    var q = [];
    for (var i = 0; i < state.playlists.length; i++) {
      if (state.playlists[i].included !== false) q.push(i);
    }
    if (state.chain.shuffle) {
      var rand = global.HFDSP.lcg((Math.random() * 1e9) | 0);
      for (var j = q.length - 1; j > 0; j--) {
        var k = Math.floor(rand() * (j + 1));
        var tmp = q[j]; q[j] = q[k]; q[k] = tmp;
      }
    }
    state.queue = q;
    state.queuePos = 0;
  }

  async function startPlayback(pi, mode) {
    var state = U.state;
    var pl = state.playlists[pi];
    if (!pl) return;

    if (M.playbackDuration(pl) <= 0) {
      U.setStatus('Add a row with a duration above 0 first.', 'warn');
      return;
    }

    pl.seed = (Math.random() * 1e9) | 0;
    state.play = { pi: pi, mode: mode };
    state.paused = false;
    state.active = { pi: pi, ri: -1 };

    /* Paint the new state before awaiting the worklet load so the first
       playback status is not overwritten (and scrolled back) by a late render. */
    U.renderAll();

    try {
      U.player.setVolume(state.masterVol / 100);
      await U.player.play(engineRows(pl), engineOpts(pl));
    } catch (err) {
      state.play = null;
      U.renderAll();
      U.setStatus('Audio failed: ' + err.message, 'error');
      return;
    }

    requestWakeLock();
    syncMediaSession();
    U.setStatus('Playing ' + pl.name);
  }

  function stopPlayback(silent) {
    U.player.stop();
    U.state.play = null;
    U.state.paused = false;
    U.state.active = { pi: -1, ri: -1 };
    releaseWakeLock();
    syncMediaSession();
    U.renderAll();
    if (!silent) U.setStatus('Stopped');
  }

  function togglePlay(pi) {
    if (U.state.play && U.state.play.pi === pi) {
      stopPlayback(false);
      return;
    }
    startPlayback(pi, 'single');
  }

  function onPlayAll() {
    buildQueue();
    if (!U.state.queue.length) {
      U.setStatus('No playlists to play.', 'warn');
      return;
    }
    startPlayback(U.state.queue[0], 'all');
  }

  async function togglePause() {
    var state = U.state;
    if (!state.play) return;
    U.buzz(8);
    var pl = state.playlists[state.play.pi];

    if (!state.paused) {
      var ok = await U.player.pause();
      if (!ok) {
        U.setStatus('Cannot pause audio here.', 'warn');
        return;
      }
      state.paused = true;
      releaseWakeLock();
      syncMediaSession();
      U.syncChrome();
      U.setStatus('Paused · ' + pl.name);
      return;
    }

    var resumed = await U.player.resume();
    if (!resumed) {
      U.setStatus('Cannot resume audio here.', 'error');
      return;
    }
    state.paused = false;
    requestWakeLock();
    syncMediaSession();
    U.syncChrome();
    U.setStatus('Playing ' + pl.name);
  }

  function onDockPrimary() {
    if (U.state.play) togglePause();
    else onPlayAll();
  }

  function navOrder() {
    var out = [];
    for (var i = 0; i < U.state.playlists.length; i++) {
      if (U.state.playlists[i].included !== false) out.push(i);
    }
    return out;
  }

  function canStep(dir) {
    var state = U.state;
    if (!state.play) return false;
    if (state.play.mode === 'all') {
      if (!state.queue.length) return false;
      var p = state.queuePos + dir;
      return (p >= 0 && p < state.queue.length) || (state.chain.loop && state.queue.length > 1);
    }
    var order = navOrder();
    var pos = order.indexOf(state.play.pi);
    if (pos < 0) return false;
    var n = pos + dir;
    return (n >= 0 && n < order.length) || (state.chain.loop && order.length > 1);
  }

  function stepPlaylist(dir) {
    var state = U.state;
    if (!state.play) return;

    if (state.play.mode === 'all') {
      if (!state.queue.length) return;
      var p = state.queuePos + dir;
      if (p < 0 || p >= state.queue.length) {
        if (!state.chain.loop || state.queue.length < 2) return;
        p = (p + state.queue.length) % state.queue.length;
      }
      state.queuePos = p;
      startPlayback(state.queue[p], 'all');
      return;
    }

    var order = navOrder();
    var pos = order.indexOf(state.play.pi);
    if (pos < 0) return;
    var n = pos + dir;
    if (n < 0 || n >= order.length) {
      if (!state.chain.loop || order.length < 2) return;
      n = (n + order.length) % order.length;
    }
    startPlayback(order[n], 'single');
  }

  function onStatus(idx, elapsed) {
    var state = U.state;
    var els = U.els;
    if (!state.play) return;
    var pi = state.play.pi;
    var moved = state.active.pi !== pi || state.active.ri !== idx;
    state.active.pi = pi;
    state.active.ri = idx;

    if (moved) {
      var rows = els.list.querySelectorAll('article.row');
      for (var i = 0; i < rows.length; i++) {
        var el = rows[i];
        var isActive = (+el.dataset.pi === pi) && (+el.dataset.ri === idx);
        el.classList.toggle('active', isActive);
        var tl = el.querySelector('[data-time]');
        if (tl) {
          var rpi = +el.dataset.pi;
          var rri = +el.dataset.ri;
          var pl = state.playlists[rpi];
          tl.textContent = U.fmtTime(isActive ? 0 : (pl && pl.rows[rri] ? pl.rows[rri].duration : 0));
        }
      }
      U.followActive();
      syncMediaSession();
    }

    var curPl = state.playlists[pi];
    var row = idx >= 0 && curPl ? curPl.rows[idx] : null;
    var dur = row ? row.duration : 0;

    if (idx >= 0) {
      var cur = els.list.querySelector('[data-time="' + pi + ':' + idx + '"]');
      if (cur) cur.textContent = U.fmtTime(elapsed);
    }

    els.dockFill.style.width = dur > 0 ? Math.min(100, (elapsed / dur) * 100) + '%' : '0%';
    els.dockTime.textContent = idx >= 0 ? U.fmtTime(elapsed) + ' / ' + U.fmtTime(dur) : '';

    if (Date.now() >= U.statusHold) {
      var label = 'Playing · ' + curPl.name + (idx >= 0 ? ' · row ' + (idx + 1) : '');
      if (els.dockInfo.textContent !== label) {
        els.dockInfo.textContent = label;
        els.dockInfo.dataset.kind = '';
      }
    }
  }

  function onFinished() {
    var state = U.state;
    if (!state.play) return;

    if (state.play.mode === 'all') {
      state.queuePos += 1;
      if (state.queuePos < state.queue.length) {
        var next = state.queue[state.queuePos];
        if (state.playlists[next]) {
          startPlayback(next, 'all');
          return;
        }
      }
      if (state.chain.loop) {
        buildQueue();
        if (state.queue.length) {
          startPlayback(state.queue[0], 'all');
          return;
        }
      }
    }
    stopPlayback(true);
    U.setStatus('Finished');
  }

  async function testStereo() {
    if (!U.player.supported()) {
      U.setStatus('This browser has no Web Audio support — stereo test unavailable.', 'error');
      return;
    }
    try {
      await U.player.testStereo(function (step) {
        if (step === 'left') U.setStatus('Testing stereo · Left…', 'busy');
        else if (step === 'right') U.setStatus('Testing stereo · Right…', 'busy');
        else if (step === 'done') U.setStatus('Stereo test done', 'ok');
      });
    } catch (err) {
      U.setStatus('Stereo test failed: ' + err.message, 'error');
    }
  }

  /* ── wake lock ───────────────────────────────────────────── */

  async function requestWakeLock() {
    if (U.state.keepScreenOn === false) {
      releaseWakeLock();
      return;
    }
    try {
      if ('wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (e) {
      wakeLock = null;
    }
  }

  function releaseWakeLock() {
    try {
      if (wakeLock) wakeLock.release();
    } catch (e) { /* already gone */ }
    wakeLock = null;
  }

  U.engineRows = engineRows;
  U.engineOpts = engineOpts;
  U.pushUpdate = pushUpdate;
  U.buildQueue = buildQueue;
  U.startPlayback = startPlayback;
  U.stopPlayback = stopPlayback;
  U.togglePlay = togglePlay;
  U.onPlayAll = onPlayAll;
  U.togglePause = togglePause;
  U.onDockPrimary = onDockPrimary;
  U.canStep = canStep;
  U.stepPlaylist = stepPlaylist;
  U.onStatus = onStatus;
  U.onFinished = onFinished;
  U.testStereo = testStereo;
  U.requestWakeLock = requestWakeLock;
  U.releaseWakeLock = releaseWakeLock;
  U.bindMediaSession = bindMediaSession;
  U.syncMediaSession = syncMediaSession;
  U.syncAndroidKeepScreen = syncAndroidKeepScreen;
})(typeof globalThis !== 'undefined' ? globalThis : this);
