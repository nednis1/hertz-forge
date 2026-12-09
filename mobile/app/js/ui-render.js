/* ============================================================
   Hertz Forge — mobile UI rendering, focus & scroll
   ============================================================ */
(function (global) {
  'use strict';

  var M = global.HFModel;
  var U = global.HFUI = global.HFUI || {};

  var ignoreScrollUntil = 0;   /* programmatic scrolls must not count as user scrolls */
  var manualScrollAt = 0;
  var FOLLOW_HOLD = 6000;      /* leave the page alone for this long after a manual scroll */

  /* ── markup ──────────────────────────────────────────────── */

  function ctlAttrs(pi, ri, scope, field, side) {
    return 'data-pi="' + pi + '" data-ri="' + ri + '" data-scope="' + scope +
      '" data-field="' + field + '"' + (side ? ' data-side="' + side + '"' : '');
  }

  /* Slider plus a typed twin. The number beside the label is a real input, so
     exact values can be entered instead of dragged out of a 0-2000 range. */
  function rangeField(pi, ri, scope, field, side, value, min, max, step, unit, label) {
    var v = +value;
    var shown = String(Math.round(v * 100) / 100);
    return '<label class="field"><span class="lab-row"><span class="lab">' + label + '</span>' +
      '<span class="num-wrap"><input class="num num-inline" type="number" data-num="1"' +
        ' inputmode="decimal" enterkeyhint="done" aria-label="' + label + ' value"' +
        ' min="' + min + '" max="' + max + '" step="' + step + '" value="' + shown + '"' +
        ' data-unit="' + (unit || '') + '" ' + ctlAttrs(pi, ri, scope, field, side) + '>' +
        (unit ? '<em class="unit">' + unit + '</em>' : '') + '</span></span>' +
      '<input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v +
      '" data-unit="' + (unit || '') + '" ' + ctlAttrs(pi, ri, scope, field, side) + '>' +
      '</label>';
  }

  function waveField(pi, ri, scope, field, side, value, label) {
    return '<label class="field"><span class="lab">' + label + '</span>' +
      '<select ' + ctlAttrs(pi, ri, scope, field, side) + '>' +
      M.WAVES.map(function (w) {
        return '<option value="' + w + '"' + (w === value ? ' selected' : '') + '>' +
          w.charAt(0).toUpperCase() + w.slice(1) + '</option>';
      }).join('') + '</select></label>';
  }

  function numField(pi, ri, scope, field, side, value, min, max, step, unit, label) {
    return '<label class="field"><span class="lab">' + label + '</span><span class="ctl">' +
      '<input class="num" type="number" inputmode="decimal" enterkeyhint="done" min="' + min + '" max="' + max +
      '" step="' + step + '" value="' + Math.round(value) + '" data-unit="' + (unit || '') + '" ' +
      ctlAttrs(pi, ri, scope, field, side) + '><em class="unit">' + (unit || '') + '</em>' +
      '</span></label>';
  }

  function sidesBody(pi, ri, row) {
    function side(s) {
      var ch = row[s];
      var tag = s === 'left' ? 'L' : 'R';
      return '<div class="side"><h4>' + tag + '</h4>' +
        rangeField(pi, ri, 'ch', 'carrier', s, ch.carrier, 0, 2000, 1, 'Hz', 'Carrier') +
        waveField(pi, ri, 'ch', 'wave', s, ch.wave, 'Wave') +
        rangeField(pi, ri, 'ch', 'bw', s, ch.bw_freq, 0, 100, 0.5, 'Hz', 'BW') +
        rangeField(pi, ri, 'ch', 'amp', s, ch.amp_val, 0, 100, 1, '', 'Amp') +
        rangeField(pi, ri, 'ch', 'vol', s, ch.vol, 0, 100, 1, '%', 'Vol') +
        '</div>';
    }
    return '<div class="sides">' + side('left') + side('right') + '</div>';
  }

  function binBody(pi, ri, row) {
    return '<div class="bin">' +
      rangeField(pi, ri, 'bi', 'bi-carrier', '', row.bi_carrier, 0, 2000, 1, 'Hz', 'Center') +
      waveField(pi, ri, 'bi', 'bi-wave', '', row.bi_wave, 'Wave') +
      rangeField(pi, ri, 'bi', 'bi-bw', '', row.bi_bw, 0, 100, 0.5, 'Hz', 'Beat') +
      '<div class="sides">' +
        '<div class="side"><h4>L</h4>' +
          '<div class="field"><span class="lab">Carrier</span><span class="ctl">' +
            '<b class="comp" data-comp="bin-l">' + (row.bi_carrier - row.bi_bw / 2).toFixed(2) +
            ' Hz</b></span></div>' +
          rangeField(pi, ri, 'ch', 'bi-amp', 'left', row.bi_left_amp, 0, 100, 1, '', 'Amp') +
          rangeField(pi, ri, 'ch', 'vol', 'left', row.left.vol, 0, 100, 1, '%', 'Vol') +
        '</div>' +
        '<div class="side"><h4>R</h4>' +
          '<div class="field"><span class="lab">Carrier</span><span class="ctl">' +
            '<b class="comp" data-comp="bin-r">' + (row.bi_carrier + row.bi_bw / 2).toFixed(2) +
            ' Hz</b></span></div>' +
          rangeField(pi, ri, 'ch', 'bi-amp', 'right', row.bi_right_amp, 0, 100, 1, '', 'Amp') +
          rangeField(pi, ri, 'ch', 'vol', 'right', row.right.vol, 0, 100, 1, '%', 'Vol') +
        '</div>' +
      '</div></div>';
  }

  function advBody(pi, ri, row) {
    function side(s) {
      var ch = row[s];
      var eff = U.effectiveCarrier(row, s);
      var tag = s === 'left' ? 'L' : 'R';
      return '<div class="side"><h4>' + tag + ' · advanced</h4>' +
        rangeField(pi, ri, 'ch', 'bi', s, ch.bi_val, 0, 100, 1, '', 'Bi') +
        '<label class="chk"><input type="checkbox" ' + ctlAttrs(pi, ri, 'ch', 'fm', s) +
          (ch.fm_on ? ' checked' : '') + '> FM</label>' +
        numField(pi, ri, 'ch', 'fm-lo', s, eff + ch.fm_offset_lo, 0, 2000, 1, 'Hz', 'From') +
        numField(pi, ri, 'ch', 'fm-hi', s, eff + ch.fm_offset_hi, 0, 2000, 1, 'Hz', 'To') +
        '</div>';
    }
    return '<div class="sides">' + side('left') + side('right') + '</div>';
  }

  function rowBodyHTML(pi, ri, row) {
    var mode = row.binaural_on ? 'bin' : (row.adv_on ? 'adv' : 'norm');
    var d = 'data-pi="' + pi + '" data-ri="' + ri + '"';

    var html = '<div class="row-top">' +
      '<div class="seg">' +
        '<button class="seg-btn' + (mode === 'norm' ? ' on' : '') + '" data-act="row-mode" data-mode="norm" ' + d + '>Normal</button>' +
        '<button class="seg-btn' + (mode === 'bin' ? ' on' : '') + '" data-act="row-mode" data-mode="bin" ' + d + '>Binaural</button>' +
      '</div>' +
      (mode === 'norm'
        ? '<button class="seg-btn adv-toggle' + (row.adv_on ? ' on' : '') + '" data-act="row-mode" data-mode="' +
          (row.adv_on ? 'norm' : 'adv') + '" ' + d + '>Adv ' + U.icon(row.adv_on ? 'chevron-down' : 'chevron-right') + '</button>'
        : '') +
      '<label class="chk"><input type="checkbox" ' + ctlAttrs(pi, ri, 'row', 'sync') +
        (row.sync_on ? ' checked' : '') + '> sync</label>' +
      '<label class="dur">for <input class="num" type="number" inputmode="numeric" enterkeyhint="done" min="0" max="36000" step="1" value="' +
        Math.round(row.duration) + '" ' + ctlAttrs(pi, ri, 'row', 'duration') + '> s</label>' +
      '</div>';

    if (mode === 'bin') return html + binBody(pi, ri, row);
    html += sidesBody(pi, ri, row);
    if (mode === 'adv') html += advBody(pi, ri, row);
    return html;
  }

  function rowSummary(row) {
    if (row.binaural_on) {
      return 'Binaural · ' + Math.round(row.bi_carrier) + ' Hz · ' + row.bi_bw + ' Hz beat';
    }
    if (row.adv_on) return 'Adv · ' + Math.round(row.left.carrier) + ' Hz';
    var wave = row.left.wave || 'sine';
    return 'Normal · ' + Math.round(row.left.carrier) + ' Hz · ' +
      wave.charAt(0).toUpperCase() + wave.slice(1);
  }

  function rowHTML(pi, ri, row) {
    var active = U.state.active.pi === pi && U.state.active.ri === ri;
    var name = row.name || ('Row ' + (ri + 1));
    var d = 'data-pi="' + pi + '" data-ri="' + ri + '"';
    var check = '<label class="check-wrap"><input type="checkbox" class="check" ' +
      ctlAttrs(pi, ri, 'row', 'include') + (row.included !== false ? ' checked' : '') +
      ' aria-label="Include row"></label>';
    var bodyId = 'rb-' + pi + '-' + ri;
    var caret = '<button class="caret-btn" type="button" data-act="row-toggle" ' + d +
      ' aria-label="' + (row.collapsed ? 'Expand row' : 'Collapse row') + '"' +
      ' aria-expanded="' + (row.collapsed ? 'false' : 'true') + '"' +
      (row.collapsed ? '' : ' aria-controls="' + bodyId + '"') + '>' +
      U.icon(row.collapsed ? 'chevron-right' : 'chevron-down') + '</button>';
    var more = '<button class="icon" type="button" data-act="row-more" ' + d +
      ' aria-label="Row actions" aria-haspopup="dialog">' + U.icon('more') + '</button>';

    /* Collapsed rows keep name and summary on two lines inside one 48px head,
       so a folded row costs a single line of scrolling height. */
    if (row.collapsed) {
      return '<article class="row collapsed' + (active ? ' active' : '') + '" ' + d + '>' +
        '<div class="row-head">' + check + caret +
          '<span class="row-text">' +
            '<span class="row-name">' + U.esc(name) + '</span>' +
            '<span class="row-sum">' + rowSummary(row) + '</span>' +
          '</span>' +
          '<span class="row-time" data-time="' + pi + ':' + ri + '">' + U.fmtTime(row.duration) + '</span>' +
          more +
        '</div>' +
      '</article>';
    }

    return '<article class="row' + (active ? ' active' : '') + '" ' + d + '>' +
      '<div class="row-head">' + check + caret +
        '<span class="row-text"><span class="row-name">' + U.esc(name) + '</span></span>' +
        '<span class="row-time" data-time="' + pi + ':' + ri + '">' +
          U.fmtTime(active ? 0 : row.duration) + '</span>' +
        more +
      '</div>' +
      '<div class="row-body" id="' + bodyId + '">' + rowBodyHTML(pi, ri, row) + '</div>' +
    '</article>';
  }

  function playlistHTML(pl, pi) {
    var playing = !!(U.state.play && U.state.play.pi === pi);
    var total = M.playbackDuration(pl);
    var d = 'data-pi="' + pi + '"';
    var rowsId = 'pl-rows-' + pi;
    var caret = '<button class="caret-btn" type="button" data-act="pl-toggle" ' + d +
      ' aria-label="' + (pl.collapsed ? 'Expand playlist' : 'Collapse playlist') + '"' +
      ' aria-expanded="' + (pl.collapsed ? 'false' : 'true') + '"' +
      (pl.collapsed ? '' : ' aria-controls="' + rowsId + '"') + '>' +
      U.icon(pl.collapsed ? 'chevron-right' : 'chevron-down') + '</button>';

    return '<section class="pl' + (pl.collapsed ? ' collapsed' : '') + (playing ? ' playing' : '') + '" ' + d + '>' +
      '<div class="pl-head">' +
        '<label class="check-wrap"><input type="checkbox" class="check" ' + ctlAttrs(pi, 0, 'pl', 'include') +
          (pl.included !== false ? ' checked' : '') + ' aria-label="Include playlist"></label>' +
        caret +
        '<div class="pl-title">' +
          '<input class="pl-name" type="text" enterkeyhint="done" value="' + U.esc(pl.name) + '" ' +
            ctlAttrs(pi, 0, 'pl', 'name') + ' aria-label="Playlist name">' +
          '<span class="total" data-total="' + pi + '">' + U.fmtTime(total) + '</span>' +
        '</div>' +
        '<button class="btn play' + (playing ? ' stop' : '') + '" type="button" data-act="pl-play" ' + d +
          ' aria-label="' + (playing ? 'Stop playlist' : 'Play playlist') + '">' +
          U.icon(playing ? 'stop' : 'play') + '</button>' +
        '<button class="icon" type="button" data-act="pl-more" ' + d +
          ' aria-label="Playlist actions" aria-haspopup="dialog">' + U.icon('more') + '</button>' +
      '</div>' +
      '<div class="pl-meta">' +
        '<label class="chk"><input type="checkbox" ' + ctlAttrs(pi, 0, 'pl', 'loop') +
          (pl.row_loop ? ' checked' : '') + '> loop</label>' +
        '<label class="chk"><input type="checkbox" ' + ctlAttrs(pi, 0, 'pl', 'shuffle') +
          (pl.row_shuffle ? ' checked' : '') + '> shuffle</label>' +
        '<label class="chk tiny">rows <input class="num" type="number" inputmode="numeric" enterkeyhint="done" min="0" max="99" value="' +
          (pl.play_rows | 0) + '" ' + ctlAttrs(pi, 0, 'pl', 'playrows') + '></label>' +
      '</div>' +
      (pl.collapsed ? '' :
        '<div class="rows" id="' + rowsId + '">' + pl.rows.map(function (r, ri) {
          return rowHTML(pi, ri, r);
        }).join('') + '</div>' +
        '<button class="btn add" type="button" data-act="row-add" ' + d + '>' + U.icon('add') + 'row</button>') +
      '</section>';
  }

  /* ── focus, scroll & chrome ──────────────────────────────── */

  /* Rebuilds the playlist list while keeping the viewport and the focused
     control where the user left them. Structural edits otherwise jump the
     page, close the keyboard and lose the caret. */
  function renderAll(opts) {
    opts = opts || {};
    var scrollY = window.scrollY;
    var focus = captureFocus();
    var anchor = opts.anchor || null;
    var anchorSel = anchor ? selectorForEl(anchor) : null;
    var anchorTop = anchor ? anchor.getBoundingClientRect().top : 0;

    U.els.list.innerHTML = U.state.playlists.map(playlistHTML).join('');

    var again = anchorSel ? U.els.list.querySelector(anchorSel) : null;
    if (anchor && again) {
      /* Keep the control the user just tapped under their thumb. */
      var delta = again.getBoundingClientRect().top - anchorTop;
      scrollTo(window.scrollY + delta);
    } else {
      scrollTo(scrollY);
    }
    restoreFocus(focus);
    syncChrome();
  }

  /* Keeps the field being edited visible above the dock once the keyboard opens. */
  function ensureFieldVisible(el) {
    if (!el || document.activeElement !== el) return;
    var r = el.getBoundingClientRect();
    var dockH = U.els.dock ? U.els.dock.getBoundingClientRect().height : 0;
    var floor = window.innerHeight - dockH - 16;
    var ceil = 64;
    if (r.bottom > floor) scrollTo(window.scrollY + (r.bottom - floor), true);
    else if (r.top < ceil) scrollTo(window.scrollY - (ceil - r.top), true);
  }

  function scrollTo(y, smooth) {
    ignoreScrollUntil = Date.now() + (smooth ? 700 : 200);
    try {
      window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
    } catch (e) {
      window.scrollTo(0, Math.max(0, y));
    }
  }

  function noteScroll() {
    if (Date.now() < ignoreScrollUntil) return;
    manualScrollAt = Date.now();
  }

  /* Bring the active row into the visible band below the sticky headers and
     above the dock. Suppressed briefly after the user scrolls by hand. */
  function followActive() {
    if (!U.state.play || U.state.paused || U.isSheetOpen()) return;
    if (Date.now() - manualScrollAt < FOLLOW_HOLD) return;

    var pi = U.state.active.pi;
    var ri = U.state.active.ri;
    if (pi < 0 || ri < 0) return;

    var rowEl = U.els.list.querySelector('article.row[data-pi="' + pi + '"][data-ri="' + ri + '"]');
    if (!rowEl) return;

    var head = rowEl.querySelector('.row-head') || rowEl;
    var rect = head.getBoundingClientRect();
    var topbar = document.querySelector('.topbar');
    var plHead = document.querySelector('section.pl[data-pi="' + pi + '"] .pl-head');
    /* After scrolling, the playlist header sticks under the top bar, so the
       row must clear both. (Its current rect can be far down the page.) */
    var top = (topbar ? topbar.getBoundingClientRect().height : 0) +
      (plHead ? plHead.offsetHeight : 0) + 8;
    var dock = U.els.dock ? U.els.dock.getBoundingClientRect() : null;
    var bottom = window.innerHeight - (dock ? dock.height : 0) - 8;

    if (rect.top >= top && rect.bottom <= bottom) return;
    scrollTo(window.scrollY + rect.top - top, true);
  }

  /* Stable identity for a rendered control, independent of DOM order. */
  function selectorForEl(el) {
    if (!el || !el.dataset) return null;
    var ds = el.dataset;
    var parts = [];
    if (ds.act) parts.push('[data-act="' + ds.act + '"]');
    if (ds.scope) parts.push('[data-scope="' + ds.scope + '"]');
    if (ds.field) parts.push('[data-field="' + ds.field + '"]');
    /* A field has two controls (slider and typed twin); keep them distinct. */
    if (ds.num) parts.push('[data-num]');
    else if (ds.scope) parts.push(':not([data-num])');
    if (ds.side) parts.push('[data-side="' + ds.side + '"]');
    if (ds.mode) parts.push('[data-mode="' + ds.mode + '"]');
    if (ds.pi != null) parts.push('[data-pi="' + ds.pi + '"]');
    if (ds.ri != null) parts.push('[data-ri="' + ds.ri + '"]');
    return parts.length ? parts.join('') : null;
  }

  function captureFocus() {
    var el = document.activeElement;
    if (!el || el === document.body || !U.els.list.contains(el)) return null;
    var sel = selectorForEl(el);
    if (!sel) return null;
    var start = null;
    var end = null;
    try {
      if (typeof el.selectionStart === 'number') {
        start = el.selectionStart;
        end = el.selectionEnd;
      }
    } catch (e) {
      /* number inputs reject selection reads in some browsers */
    }
    return { sel: sel, start: start, end: end };
  }

  function restoreFocus(key) {
    if (!key) return;
    var el = U.els.list.querySelector(key.sel);
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch (e) {
      return;
    }
    if (key.start != null) {
      try {
        el.setSelectionRange(key.start, key.end);
      } catch (e) {
        /* not a text input */
      }
    }
  }

  function syncChrome() {
    var els = U.els;
    var state = U.state;
    var playing = !!state.play;
    var paused = playing && state.paused;
    els.dockPlay.innerHTML = U.icon(playing ? (paused ? 'play' : 'pause') : 'play');
    els.dockPlay.setAttribute('aria-label', playing ? (paused ? 'Resume' : 'Pause') : 'Play all');
    els.stop.hidden = !playing;
    setToggle(els.chainLoop, state.chain.loop);
    setToggle(els.chainShuffle, state.chain.shuffle);
    els.vol.value = state.masterVol;
    if (els.volNum && els.volNum !== document.activeElement) {
      els.volNum.value = Math.round(state.masterVol);
    }
    els.volLabel.textContent = Math.round(state.masterVol) + '%';
    els.prev.disabled = !U.canStep(-1);
    els.next.disabled = !U.canStep(1);
    if (!playing) {
      els.dockTime.textContent = '';
      els.dockFill.style.width = '0%';
    }
  }

  function setToggle(btn, on) {
    btn.classList.toggle('on', !!on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function refreshTotal(pi) {
    var el = U.els.list.querySelector('[data-total="' + pi + '"]');
    if (el) el.textContent = U.fmtTime(M.playbackDuration(U.state.playlists[pi]));
  }

  U.ctlAttrs = ctlAttrs;
  U.rowSummary = rowSummary;
  U.renderAll = renderAll;
  U.ensureFieldVisible = ensureFieldVisible;
  U.noteScroll = noteScroll;
  U.followActive = followActive;
  U.syncChrome = syncChrome;
  U.setToggle = setToggle;
  U.refreshTotal = refreshTotal;
})(typeof globalThis !== 'undefined' ? globalThis : this);
