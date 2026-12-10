/* ============================================================
   Hertz Forge — mobile UI entry, edits, structure & events
   ============================================================ */
(function (global) {
  'use strict';

  var M = global.HFModel;
  var U = global.HFUI = global.HFUI || {};
  var player = new global.HFPlayer.Player();

  var state = {
    playlists: [],
    masterVol: 50,
    chain: { loop: false, shuffle: false },
    keepScreenOn: true,
    play: null,              /* { pi, mode } */
    queue: [],
    queuePos: 0,
    active: { pi: -1, ri: -1 },
    paused: false
  };

  var els = {};
  var saveTimer = 0;

  U.state = state;
  U.els = els;
  U.player = player;
  U.statusHold = 0;   /* keep a transient message visible over playback text */

  /* ── helpers ─────────────────────────────────────────────── */

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Inline sprite glyph from index.html — consistent across platforms. */
  function icon(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true" focusable="false">' +
      '<use href="#i-' + name + '"></use></svg>';
  }

  function fmtTime(sec) {
    var e = Math.max(0, Math.floor(sec || 0));
    var s = e % 60;
    var m = Math.floor(e / 60) % 60;
    var h = Math.floor(e / 3600);
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }

  function setStatus(msg, kind) {
    els.dockInfo.textContent = msg || '';
    els.dockInfo.dataset.kind = kind || '';
    U.statusHold = Date.now() + (kind === 'busy' ? 60000 : 4000);
    if (!state.play) {
      els.dockTime.textContent = '';
      els.dockFill.style.width = '0%';
    }
  }

  function clampNum(v, lo, hi) {
    if (!isFinite(v)) return lo;
    return Math.min(hi, Math.max(lo, v));
  }

  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 250);
  }

  function saveNow() {
    M.saveState({
      playlists: state.playlists,
      masterVol: state.masterVol,
      chain: state.chain,
      keepScreenOn: state.keepScreenOn !== false
    });
  }

  function buzz(ms) {
    if (!navigator.vibrate) return;
    try {
      navigator.vibrate(ms || 8);
    } catch (e) {
      /* vibration is optional */
    }
  }

  /* ── model helpers used by the UI ────────────────────────── */

  function effectiveCarrier(row, side) {
    if (row.binaural_on) {
      return side === 'left'
        ? row.bi_carrier - row.bi_bw / 2
        : row.bi_carrier + row.bi_bw / 2;
    }
    return (row[side] || row.left).carrier;
  }

  function mirrorChannel(row, side) {
    var src = side === 'left' ? row.left : row.right;
    var dst = side === 'left' ? row.right : row.left;

    if (row.binaural_on) {
      if (side === 'left') {
        row.bi_right_amp = row.bi_left_amp;
        row.right.vol = row.left.vol;
      } else {
        row.bi_left_amp = row.bi_right_amp;
        row.left.vol = row.right.vol;
      }
      return;
    }

    dst.carrier = src.carrier;
    dst.wave = src.wave;
    dst.bw_freq = src.bw_freq;
    dst.amp_val = src.amp_val;
    dst.vol = src.vol;
    dst.bi_val = src.bi_val;
    dst.fm_on = src.fm_on;
    dst.fm_offset_lo = src.fm_offset_lo;
    dst.fm_offset_hi = src.fm_offset_hi;
  }

  function carryNormalToBin(row) {
    row.bi_carrier = (row.left.carrier + row.right.carrier) / 2;
    row.bi_bw = row.left.bw_freq;
    row.bi_wave = row.left.wave;
    row.left.carrier = row.bi_carrier - row.bi_bw / 2;
    row.right.carrier = row.bi_carrier + row.bi_bw / 2;
    row.left.bw_freq = row.bi_bw;
    row.right.bw_freq = row.bi_bw;
  }

  function carryBinToNormal(row) {
    row.left.carrier = row.bi_carrier;
    row.right.carrier = row.bi_carrier;
    row.left.bw_freq = row.bi_bw;
    row.right.bw_freq = row.bi_bw;
    row.left.wave = row.bi_wave;
    row.right.wave = row.bi_wave;
  }

  /* ── syncing controls back to the model ──────────────────── */

  var CH_KEY = {
    carrier: 'carrier', wave: 'wave', bw: 'bw_freq', amp: 'amp_val',
    vol: 'vol', bi: 'bi_val', fm: 'fm_on'
  };

  /* Keeps a slider and its typed twin showing the same value. */
  function syncFieldTwin(inp) {
    var wrap = inp.closest ? inp.closest('label.field') : null;
    if (!wrap) return;
    var range = wrap.querySelector('input[type="range"]');
    var num = wrap.querySelector('input[data-num]');
    if (!range || !num) return;
    var target = inp === num ? range : num;
    if (target === document.activeElement) return;
    if (inp === num && num.value === '') return;
    target.value = inp.value;
  }

  function refreshRowInputs(pi, ri) {
    var rowEl = els.list.querySelector('article.row[data-pi="' + pi + '"][data-ri="' + ri + '"]');
    var row = state.playlists[pi] && state.playlists[pi].rows[ri];
    if (!rowEl || !row) return;

    var inputs = rowEl.querySelectorAll('[data-scope]');
    for (var i = 0; i < inputs.length; i++) {
      var inp = inputs[i];
      /* Never rewrite the control the user is typing into. */
      if (inp === document.activeElement) continue;
      var scope = inp.dataset.scope;
      var f = inp.dataset.field;
      var side = inp.dataset.side;
      var v;

      if (scope === 'ch') {
        var ch = row[side || 'left'];
        if (!ch) continue;
        if (f === 'bi-amp') v = side === 'right' ? row.bi_right_amp : row.bi_left_amp;
        else if (f === 'fm-lo') v = Math.round(effectiveCarrier(row, side) + ch.fm_offset_lo);
        else if (f === 'fm-hi') v = Math.round(effectiveCarrier(row, side) + ch.fm_offset_hi);
        else if (CH_KEY[f]) v = ch[CH_KEY[f]];
      } else if (scope === 'bi') {
        v = { 'bi-carrier': row.bi_carrier, 'bi-bw': row.bi_bw, 'bi-wave': row.bi_wave }[f];
      } else if (scope === 'row' && f === 'duration') {
        v = Math.round(row.duration);
      } else {
        continue;
      }

      if (inp.type === 'checkbox') inp.checked = !!v;
      else inp.value = v;
    }

    var cl = rowEl.querySelector('[data-comp="bin-l"]');
    if (cl) cl.textContent = (row.bi_carrier - row.bi_bw / 2).toFixed(2) + ' Hz';
    var cr = rowEl.querySelector('[data-comp="bin-r"]');
    if (cr) cr.textContent = (row.bi_carrier + row.bi_bw / 2).toFixed(2) + ' Hz';

    var tl = rowEl.querySelector('[data-time]');
    if (tl && !(state.active.pi === pi && state.active.ri === ri)) tl.textContent = fmtTime(row.duration);

    U.refreshTotal(pi);
  }

  /* ── edits ───────────────────────────────────────────────── */

  function handleEdit(e) {
    var t = e.target;
    var scope = t.dataset.scope;
    if (!scope) return;

    var pi = Number(t.dataset.pi);
    var pl = state.playlists[pi];
    if (!pl) return;
    var ri = Number(t.dataset.ri);
    var row = pl.rows[ri];

    if (scope === 'pl') {
      switch (t.dataset.field) {
        case 'name':
          pl.name = t.value;
          saveSoon();
          return;
        case 'include':
          pl.included = t.checked;
          break;
        case 'loop':
          pl.row_loop = t.checked;
          break;
        case 'shuffle':
          pl.row_shuffle = t.checked;
          break;
        case 'playrows':
          if (t.value === '') return;
          pl.play_rows = Math.round(clampNum(+t.value, 0, 999));
          U.refreshTotal(pi);
          break;
      }
      saveSoon();
      U.pushUpdate(pi);
      return;
    }

    if (!row) return;

    if (scope === 'row') {
      switch (t.dataset.field) {
        case 'include':
          row.included = t.checked;
          U.refreshTotal(pi);
          break;
        case 'duration':
          if (t.value === '') return;
          row.duration = Math.round(clampNum(+t.value, 0, 36000));
          var durLbl = els.list.querySelector('[data-time="' + pi + ':' + ri + '"]');
          if (durLbl && !(state.active.pi === pi && state.active.ri === ri)) {
            durLbl.textContent = fmtTime(row.duration);
          }
          U.refreshTotal(pi);
          break;
        case 'sync':
          row.sync_on = t.checked;
          if (t.checked) {
            mirrorChannel(row, 'left');
            refreshRowInputs(pi, ri);
          }
          break;
      }
      saveSoon();
      U.pushUpdate(pi);
      return;
    }

    if (scope === 'bi') {
      switch (t.dataset.field) {
        case 'bi-carrier':
          row.bi_carrier = clampNum(+t.value, 0, 2000);
          break;
        case 'bi-bw':
          row.bi_bw = clampNum(+t.value, 0, 100);
          break;
        case 'bi-wave':
          row.bi_wave = t.value;
          break;
      }
      refreshRowInputs(pi, ri);
      saveSoon();
      U.pushUpdate(pi);
      return;
    }

    if (scope === 'ch') {
      var side = t.dataset.side || 'left';
      var f = t.dataset.field;
      var ch = row[side];
      if (!ch) return;

      if (f === 'bi-amp') {
        if (side === 'left') row.bi_left_amp = clampNum(+t.value, 0, 100);
        else row.bi_right_amp = clampNum(+t.value, 0, 100);
      } else if (f === 'fm') {
        ch.fm_on = t.checked;
        refreshRowInputs(pi, ri);
      } else if (f === 'fm-lo' || f === 'fm-hi') {
        if (t.value === '') return;
        var off = (+t.value) - effectiveCarrier(row, side);
        if (f === 'fm-lo') ch.fm_offset_lo = off;
        else ch.fm_offset_hi = off;
      } else if (f === 'wave') {
        ch.wave = t.value;
      } else if (CH_KEY[f]) {
        var max = f === 'carrier' ? 2000 : 100;
        ch[CH_KEY[f]] = clampNum(+t.value, 0, max);
      } else {
        return;
      }

      syncFieldTwin(t);
      if (row.sync_on) {
        mirrorChannel(row, side);
        refreshRowInputs(pi, ri);
      }
      saveSoon();
      U.pushUpdate(pi);
    }
  }

  /* ── structural actions ──────────────────────────────────── */

  function addPlaylist() {
    var pl = M.newPlaylist('Playlist ' + (state.playlists.length + 1));
    state.playlists.push(pl);
    saveNow();
    U.renderAll();
    setStatus('Added ' + pl.name);
  }

  function duplicatePlaylist(pi) {
    var src = state.playlists[pi];
    var copy = M.clone(src);
    copy.name = src.name + ' (copy)';
    M.renumber(copy);
    state.playlists.splice(pi + 1, 0, copy);
    saveNow();
    U.renderAll();
    setStatus('Duplicated ' + src.name);
  }

  function remapIndex(idx, fromIdx, toIdx) {
    if (idx < 0) return idx;
    if (idx === fromIdx) return toIdx;
    if (fromIdx < idx && idx <= toIdx) return idx - 1;
    if (toIdx <= idx && idx < fromIdx) return idx + 1;
    return idx;
  }

  function movePlaylist(pi, delta) {
    movePlaylistTo(pi, pi + delta);
  }

  function movePlaylistTo(fromPi, toPi) {
    if (fromPi < 0 || fromPi >= state.playlists.length) return;
    if (toPi < 0 || toPi >= state.playlists.length || toPi === fromPi) return;
    var item = state.playlists.splice(fromPi, 1)[0];
    state.playlists.splice(toPi, 0, item);
    if (state.play) {
      state.play.pi = remapIndex(state.play.pi, fromPi, toPi);
    }
    if (state.active.pi >= 0) {
      state.active.pi = remapIndex(state.active.pi, fromPi, toPi);
    }
    if (state.queue.length) {
      state.queue = state.queue.map(function (q) {
        return remapIndex(q, fromPi, toPi);
      });
    }
    saveNow();
    U.renderAll();
    if (U.syncMediaSession) U.syncMediaSession();
  }

  function dropPlaylist(pi) {
    var pl = state.playlists[pi];
    if (!pl) return;
    if (state.play) U.stopPlayback(true);
    state.playlists.splice(pi, 1);
    if (!state.playlists.length) state.playlists.push(M.newPlaylist('Playlist 1'));
    saveNow();
    U.renderAll();
    setStatus('Deleted ' + pl.name);
  }

  function equalizePlaylist(pi) {
    var pl = state.playlists[pi];
    if (!pl) return;
    var results = global.HFDSP.equalizeRowsDb(pl.rows);
    if (!results.length) {
      setStatus('No audible rows to equalize.', 'warn');
      return;
    }
    for (var i = 0; i < results.length; i++) {
      var item = results[i];
      var row = pl.rows[item.index];
      if (!row) continue;
      row.left.vol = item.vol;
      row.right.vol = item.vol;
    }
    saveNow();
    U.renderAll();
    U.pushUpdate(pi);
    setStatus('Equalized dB across ' + results.length + (results.length === 1 ? ' row' : ' rows'), 'ok');
  }

  function addPresetRow(pi, presetId) {
    var preset = global.HFPresets && global.HFPresets.find(presetId);
    var pl = state.playlists[pi] || state.playlists[state.playlists.length - 1];
    if (!preset || !pl) return;
    pl.rows.push(M.dictToRow(preset.config));
    M.renumber(pl);
    saveNow();
    U.renderAll();
    U.pushUpdate(state.playlists.indexOf(pl));
    setStatus('Added ' + preset.title + ' to ' + pl.name, 'ok');
  }

  function addPresetPlaylist() {
    var list = (global.HFPresets && global.HFPresets.LIST) || [];
    if (!list.length) return;
    var pl = M.newPlaylist('Starter Presets');
    pl.rows = list.map(function (p) { return M.dictToRow(p.config); });
    M.renumber(pl);
    state.playlists.push(pl);
    saveNow();
    U.renderAll();
    setStatus('Added Starter Presets (' + pl.rows.length + ' rows)', 'ok');
  }

  function addRow(pi, opener) {
    var pl = state.playlists[pi];
    pl.rows.push(M.newRow());
    M.renumber(pl);
    saveNow();
    /* Anchor on the add button so it stays under the thumb. */
    U.renderAll({ anchor: opener });
    U.pushUpdate(pi);
  }

  function dropRow(pi, ri) {
    var pl = state.playlists[pi];
    if (!pl || !pl.rows[ri]) return;
    if (state.active.pi === pi) {
      if (state.active.ri === ri) state.active = { pi: -1, ri: -1 };
      else if (state.active.ri > ri) state.active.ri -= 1;
    }
    pl.rows.splice(ri, 1);
    M.renumber(pl);
    saveNow();
    U.renderAll();
    U.pushUpdate(pi);
  }

  function duplicateRow(pi, ri) {
    var pl = state.playlists[pi];
    pl.rows.splice(ri + 1, 0, M.clone(pl.rows[ri]));
    M.renumber(pl);
    saveNow();
    U.renderAll();
    U.pushUpdate(pi);
  }

  function moveRow(pi, ri, delta) {
    moveRowTo(pi, ri, ri + delta);
  }

  function moveRowTo(pi, fromRi, toRi) {
    var pl = state.playlists[pi];
    if (!pl) return;
    if (fromRi < 0 || fromRi >= pl.rows.length) return;
    if (toRi < 0 || toRi >= pl.rows.length || toRi === fromRi) return;
    var item = pl.rows.splice(fromRi, 1)[0];
    pl.rows.splice(toRi, 0, item);
    if (state.active.pi === pi && state.active.ri >= 0) {
      if (state.active.ri === fromRi) {
        state.active.ri = toRi;
      } else if (fromRi < state.active.ri && state.active.ri <= toRi) {
        state.active.ri -= 1;
      } else if (toRi <= state.active.ri && state.active.ri < fromRi) {
        state.active.ri += 1;
      }
    }
    M.renumber(pl);
    saveNow();
    U.renderAll();
    U.pushUpdate(pi);
  }

  function moveRowToPlaylist(fromPi, fromRi, toPi) {
    var src = state.playlists[fromPi];
    var dst = state.playlists[toPi];
    if (!src || !dst || fromPi === toPi) return;
    if (fromRi < 0 || fromRi >= src.rows.length) return;

    var item = src.rows.splice(fromRi, 1)[0];
    dst.rows.push(item);

    if (state.active.pi === fromPi && state.active.ri >= 0) {
      if (state.active.ri === fromRi) state.active = { pi: -1, ri: -1 };
      else if (state.active.ri > fromRi) state.active.ri -= 1;
    }

    M.renumber(src);
    M.renumber(dst);
    saveNow();
    U.renderAll();
    U.pushUpdate(fromPi);
    U.pushUpdate(toPi);
    setStatus('Moved row to ' + dst.name, 'ok');
  }

  function setMode(pi, ri, mode) {
    var row = state.playlists[pi].rows[ri];
    if (mode === 'bin') {
      if (!row.binaural_on) carryNormalToBin(row);
      row.binaural_on = true;
      row.adv_on = false;
    } else if (mode === 'adv') {
      if (row.binaural_on) carryBinToNormal(row);
      row.binaural_on = false;
      row.adv_on = true;
    } else {
      if (row.binaural_on) carryBinToNormal(row);
      row.binaural_on = false;
      row.adv_on = false;
    }
    if (row.sync_on) mirrorChannel(row, 'left');
    saveSoon();
    U.renderAll();
    U.pushUpdate(pi);
  }

  /* ── events ──────────────────────────────────────────────── */

  function toggleRow(pi, ri) {
    var pl = state.playlists[pi];
    if (!pl || !pl.rows[ri]) return;
    pl.rows[ri].collapsed = !pl.rows[ri].collapsed;
    buzz(5);
    saveSoon();
    U.renderAll();
  }

  function togglePlaylist(pi) {
    var pl = state.playlists[pi];
    if (!pl) return;
    pl.collapsed = !pl.collapsed;
    buzz(5);
    saveSoon();
    U.renderAll();
  }

  function onHeaderTap(e) {
    if (e.target.closest('input, button, select, textarea, label, a')) return;

    var rowHead = e.target.closest('.row-head');
    if (rowHead) {
      var art = rowHead.closest('article.row');
      toggleRow(+art.dataset.pi, +art.dataset.ri);
      return;
    }

    var plHead = e.target.closest('.pl-head');
    if (plHead) {
      var sec = plHead.closest('section.pl');
      togglePlaylist(+sec.dataset.pi);
    }
  }

  function onClick(e) {
    if (U.shouldSuppressClick && U.shouldSuppressClick()) return;
    var btn = e.target.closest('[data-act]');
    if (!btn) {
      onHeaderTap(e);
      return;
    }

    var act = btn.dataset.act;
    var pi = Number(btn.dataset.pi);
    var ri = Number(btn.dataset.ri);

    if (act === 'pl-more') {
      U.openSheet('pl', pi, 0, btn);
      return;
    }
    if (act === 'row-more') {
      U.openSheet('row', pi, ri, btn);
      return;
    }
    if (act === 'row-toggle') {
      toggleRow(pi, ri);
      return;
    }
    if (act === 'pl-toggle') {
      togglePlaylist(pi);
      return;
    }
    if (act === 'row-add') {
      addRow(pi, btn);
      return;
    }
    U.performAction(act, pi, ri, btn);
  }

  function onVolume(e) {
    var typed = !!(e && e.target === els.volNum);
    var src = typed ? els.volNum : els.vol;
    if (src.value === '') return;
    state.masterVol = clampNum(+src.value, 0, 100);
    if (typed) els.vol.value = state.masterVol;
    else els.volNum.value = Math.round(state.masterVol);
    els.volLabel.textContent = Math.round(state.masterVol) + '%';
    player.setVolume(state.masterVol / 100);
    saveSoon();
  }

  function syncKeepScreenUI() {
    var on = state.keepScreenOn !== false;
    if (els.keepScreenBtn) els.keepScreenBtn.setAttribute('aria-checked', on ? 'true' : 'false');
    if (els.keepScreenLabel) els.keepScreenLabel.textContent = 'Keep screen on: ' + (on ? 'On' : 'Off');
    if (U.syncAndroidKeepScreen) U.syncAndroidKeepScreen();
  }

  function toggleKeepScreen() {
    state.keepScreenOn = !(state.keepScreenOn !== false);
    syncKeepScreenUI();
    if (state.play && !state.paused) {
      if (state.keepScreenOn) U.requestWakeLock();
      else U.releaseWakeLock();
    }
    saveSoon();
    setStatus(state.keepScreenOn ? 'Screen stays on during playback' : 'Screen may sleep during playback');
  }

  function toggleChain(key) {
    state.chain[key] = !state.chain[key];
    U.setToggle(key === 'loop' ? els.chainLoop : els.chainShuffle, state.chain[key]);
    saveSoon();
  }

  function setMenuOpen(open) {
    els.menu.hidden = !open;
    els.menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function setVolOpen(open) {
    els.volPop.hidden = !open;
    els.volBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function bind() {
    els.list.addEventListener('input', handleEdit);
    els.list.addEventListener('change', handleEdit);
    els.list.addEventListener('click', onClick);

    els.vol.addEventListener('input', onVolume);
    els.volNum.addEventListener('input', onVolume);
    els.dockPlay.addEventListener('click', U.onDockPrimary);
    els.stop.addEventListener('click', function () {
      buzz(8);
      U.stopPlayback(false);
    });
    els.prev.addEventListener('click', function () {
      buzz(6);
      U.stepPlaylist(-1);
    });
    els.next.addEventListener('click', function () {
      buzz(6);
      U.stepPlaylist(1);
    });
    els.chainLoop.addEventListener('click', function () { toggleChain('loop'); });
    els.chainShuffle.addEventListener('click', function () { toggleChain('shuffle'); });

    els.menuBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setVolOpen(false);
      setMenuOpen(els.menu.hidden);
    });
    els.volBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setMenuOpen(false);
      setVolOpen(els.volPop.hidden);
    });
    els.add.addEventListener('click', function () {
      setMenuOpen(false);
      addPlaylist();
    });
    if (els.presetsBtn) {
      els.presetsBtn.addEventListener('click', function () {
        setMenuOpen(false);
        U.openPresetSheet(state.playlists.length - 1, els.menuBtn);
      });
    }
    els.importBtn.addEventListener('click', function () {
      setMenuOpen(false);
      U.beginImport(state.playlists.length - 1);
    });
    if (els.testStereoBtn) {
      els.testStereoBtn.addEventListener('click', function () {
        setMenuOpen(false);
        buzz(6);
        U.testStereo();
      });
    }
    if (els.keepScreenBtn) {
      els.keepScreenBtn.addEventListener('click', function () {
        setMenuOpen(false);
        buzz(6);
        toggleKeepScreen();
      });
    }
    els.file.addEventListener('change', U.onFiles);
    els.sheetWrap.addEventListener('click', U.onSheetClick);

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#topMenu') && !e.target.closest('#btnMenu')) setMenuOpen(false);
      if (!e.target.closest('#volPop') && !e.target.closest('#btnVol')) setVolOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (U.isSheetOpen()) {
        if (e.key === 'Escape') {
          e.preventDefault();
          U.closeSheet();
        } else if (e.key === 'Tab') {
          U.trapSheetFocus(e);
        }
        return;
      }
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setVolOpen(false);
      }
    });

    /* Enter commits a field and dismisses the keyboard. */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || U.isSheetOpen()) return;
      var t = e.target;
      if (!t || t.tagName !== 'INPUT' || t.type === 'range') return;
      if (!els.list.contains(t)) return;
      e.preventDefault();
      t.blur();
    });

    /* The keyboard resizes the viewport; keep the focused field above the dock. */
    els.list.addEventListener('focusin', function (e) {
      var t = e.target;
      if (!t || t.tagName !== 'INPUT' || t.type === 'range') return;
      setTimeout(function () { U.ensureFieldVisible(t); }, 260);
    });

    player.onStatus = U.onStatus;
    player.onFinished = U.onFinished;
    U.bindMediaSession();
    if (U.bindRowDrag) U.bindRowDrag();

    window.addEventListener('scroll', U.noteScroll, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.play && !state.paused) U.requestWakeLock();
    });

    window.addEventListener('beforeunload', saveNow);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').catch(function () {
      /* Offline shell is a bonus, not a requirement. */
    });
  }

  function init() {
    els.list = $('playlists');
    els.dock = $('dock');
    els.dockInfo = $('dockInfo');
    els.dockTime = $('dockTime');
    els.dockFill = $('dockFill');
    els.dockPlay = $('btnDockPlay');
    els.stop = $('btnStop');
    els.prev = $('btnPrev');
    els.next = $('btnNext');
    els.vol = $('vol');
    els.volNum = $('volNum');
    els.volLabel = $('volLabel');
    els.volBtn = $('btnVol');
    els.volPop = $('volPop');
    els.chainLoop = $('btnChainLoop');
    els.chainShuffle = $('btnChainShuffle');
    els.menuBtn = $('btnMenu');
    els.menu = $('topMenu');
    els.add = $('btnAdd');
    els.presetsBtn = $('btnPresets');
    els.importBtn = $('btnImport');
    els.testStereoBtn = $('btnTestStereo');
    els.keepScreenBtn = $('btnKeepScreen');
    els.keepScreenLabel = $('keepScreenLabel');
    els.file = $('fileInput');
    els.sheetWrap = $('sheetWrap');
    els.sheet = $('sheet');
    els.sheetTitle = $('sheetTitle');
    els.sheetSub = $('sheetSub');
    els.sheetActions = $('sheetActions');
    els.sheetCancel = $('sheetCancel');

    var saved = M.loadState();
    if (saved) {
      state.playlists = saved.playlists;
      state.masterVol = saved.masterVol;
      state.chain = saved.chain;
      state.keepScreenOn = saved.keepScreenOn !== false;
    }
    if (!state.playlists.length) {
      state.playlists.push(M.newPlaylist('Playlist 1'));
    }
    saveNow(); /* persist the seeded state so a first-run session is remembered */

    player.setVolume(state.masterVol / 100);
    bind();
    syncKeepScreenUI();
    U.renderAll();
    registerServiceWorker();

    if (!player.supported()) {
      setStatus('This browser has no Web Audio support — playback is unavailable.', 'error');
    } else {
      setStatus('Ready');
    }
  }

  U.esc = esc;
  U.icon = icon;
  U.fmtTime = fmtTime;
  U.setStatus = setStatus;
  U.clampNum = clampNum;
  U.saveSoon = saveSoon;
  U.saveNow = saveNow;
  U.buzz = buzz;
  U.effectiveCarrier = effectiveCarrier;
  U.duplicatePlaylist = duplicatePlaylist;
  U.movePlaylist = movePlaylist;
  U.movePlaylistTo = movePlaylistTo;
  U.dropPlaylist = dropPlaylist;
  U.equalizePlaylist = equalizePlaylist;
  U.addPresetRow = addPresetRow;
  U.addPresetPlaylist = addPresetPlaylist;
  U.addRow = addRow;
  U.dropRow = dropRow;
  U.duplicateRow = duplicateRow;
  U.moveRow = moveRow;
  U.moveRowTo = moveRowTo;
  U.moveRowToPlaylist = moveRowToPlaylist;
  U.setMode = setMode;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
