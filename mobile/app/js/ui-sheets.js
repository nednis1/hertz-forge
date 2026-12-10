/* ============================================================
   Hertz Forge — mobile UI bottom action sheets
   ============================================================ */
(function (global) {
  'use strict';

  var M = global.HFModel;
  var U = global.HFUI = global.HFUI || {};

  var sheetState = {
    open: false,
    opener: null,
    kind: null,
    pi: -1,
    ri: -1,
    onConfirm: null
  };

  function isSheetOpen() { return sheetState.open; }

  function sheetAction(act, label, cls, disabled, iconName) {
    return '<button class="btn sheet-btn' + (cls ? ' ' + cls : '') + '" type="button" ' +
      'data-sheet-act="' + act + '"' + (disabled ? ' disabled' : '') + '>' +
      (iconName ? U.icon(iconName) : '') + '<span>' + label + '</span></button>';
  }

  function openSheet(kind, pi, ri, opener) {
    var pl = U.state.playlists[pi];
    if (!pl) return;
    if (kind === 'row' && !pl.rows[ri]) return;

    sheetState.kind = kind;
    sheetState.pi = pi;
    sheetState.ri = ri;
    sheetState.onConfirm = null;

    var title;
    var sub;
    var actions;

    if (kind === 'pl') {
      var incCount = pl.rows.filter(function (r) { return r.included !== false; }).length;
      title = pl.name || ('Playlist ' + (pi + 1));
      sub = pl.rows.length + (pl.rows.length === 1 ? ' row' : ' rows') +
        ' · ' + U.fmtTime(M.playbackDuration(pl));
      actions =
        sheetAction('pl-eq', 'Equalize dB', '', incCount < 2, 'equalizer') +
        sheetAction('pl-preset', 'Add starter preset', '', false, 'sparkles') +
        sheetAction('pl-wav', 'Export WAV', '', false, 'export') +
        sheetAction('pl-dup', 'Duplicate playlist', '', false, 'copy') +
        sheetAction('pl-up', 'Move up', '', pi === 0, 'up') +
        sheetAction('pl-down', 'Move down', '', pi === U.state.playlists.length - 1, 'down') +
        sheetAction('pl-load', 'Load .hfc into this playlist', '', false, 'import') +
        '<div class="sheet-sep" aria-hidden="true"></div>' +
        sheetAction('pl-del', 'Delete playlist', 'danger', false, 'trash');
    } else {
      var row = pl.rows[ri];
      title = row.name || ('Row ' + (ri + 1));
      sub = U.rowSummary(row) + ' · ' + U.fmtTime(row.duration);
      actions =
        sheetAction('row-dup', 'Duplicate row', '', false, 'copy') +
        sheetAction('row-up', 'Move up', '', ri === 0, 'up') +
        sheetAction('row-down', 'Move down', '', ri === pl.rows.length - 1, 'down') +
        sheetAction('row-move-pl', 'Move to playlist…', '', U.state.playlists.length < 2, 'next') +
        sheetAction('row-save', 'Save .hfc', '', false, 'export') +
        '<div class="sheet-sep" aria-hidden="true"></div>' +
        sheetAction('row-del', 'Delete row', 'danger', false, 'trash');
    }

    U.buzz(6);
    showSheet({ title: title, sub: sub, actions: actions, opener: opener });
  }

  function openPresetSheet(pi, opener) {
    var list = (global.HFPresets && global.HFPresets.LIST) || [];
    if (!list.length) return;
    var pl = U.state.playlists[pi];
    sheetState.kind = 'preset';
    sheetState.pi = pl ? pi : U.state.playlists.length - 1;
    sheetState.ri = -1;
    sheetState.onConfirm = null;

    var target = U.state.playlists[sheetState.pi];
    var actions = list.map(function (p) {
      return '<button class="btn sheet-btn sheet-preset" type="button" data-sheet-preset="' +
        U.esc(p.id) + '">' + U.icon('sparkles') +
        '<span class="sheet-preset-text"><b>' + U.esc(p.title) + '</b><small>' +
        U.esc(p.subtitle) + '</small></span></button>';
    }).join('') +
      '<div class="sheet-sep" aria-hidden="true"></div>' +
      '<button class="btn sheet-btn" type="button" data-sheet-preset="all">' +
      U.icon('add') + '<span>Add all as new playlist</span></button>';

    U.buzz(6);
    showSheet({
      title: 'Starter presets',
      sub: target ? ('Adds to ' + target.name) : 'Choose a preset',
      actions: actions,
      opener: opener
    });
  }

  function openMoveRowSheet(pi, ri) {
    var src = U.state.playlists[pi];
    if (!src || !src.rows[ri] || U.state.playlists.length < 2) return;
    sheetState.kind = 'move-row';
    sheetState.pi = pi;
    sheetState.ri = ri;
    sheetState.onConfirm = null;

    var row = src.rows[ri];
    var actions = '';
    for (var i = 0; i < U.state.playlists.length; i++) {
      if (i === pi) continue;
      var pl = U.state.playlists[i];
      var sub = pl.rows.length + (pl.rows.length === 1 ? ' row' : ' rows') +
        ' · ' + U.fmtTime(M.playbackDuration(pl));
      actions += '<button class="btn sheet-btn sheet-preset" type="button" data-sheet-move-pl="' + i + '">' +
        U.icon('next') + '<span class="sheet-preset-text"><b>' + U.esc(pl.name || ('Playlist ' + (i + 1))) +
        '</b><small>' + U.esc(sub) + '</small></span></button>';
    }

    U.buzz(6);
    showSheet({
      title: 'Move ' + (row.name || ('Row ' + (ri + 1))) + ' to…',
      sub: 'From ' + (src.name || ('Playlist ' + (pi + 1))),
      actions: actions
    });
  }

  function showSheet(cfg) {
    var els = U.els;
    if (cfg.opener) sheetState.opener = cfg.opener;
    else if (!sheetState.open) sheetState.opener = document.activeElement;

    els.sheetTitle.textContent = cfg.title || '';
    els.sheetSub.textContent = cfg.sub || '';
    els.sheetSub.hidden = !cfg.sub;
    els.sheetCancel.textContent = cfg.message ? 'Keep it' : 'Cancel';

    if (cfg.message) {
      els.sheetActions.innerHTML = '<p class="sheet-msg">' + U.esc(cfg.message) + '</p>' +
        '<button class="btn sheet-btn danger" type="button" data-sheet-confirm>' +
        U.icon('trash') + '<span>' + U.esc(cfg.confirmLabel || 'Delete') + '</span></button>';
      sheetState.onConfirm = cfg.onConfirm || null;
    } else {
      els.sheetActions.innerHTML = cfg.actions || '';
      sheetState.onConfirm = null;
    }

    els.sheetWrap.hidden = false;
    document.body.classList.add('sheet-open');
    sheetState.open = true;

    /* Confirmations focus the safe choice; action sheets focus the first action. */
    var target = cfg.message
      ? els.sheetCancel
      : els.sheetActions.querySelector('button:not([disabled])');
    if (target) {
      try {
        target.focus({ preventScroll: true });
      } catch (e) {
        target.focus();
      }
    }
  }

  function closeSheet(opts) {
    if (!sheetState.open) return;
    opts = opts || {};
    var opener = sheetState.opener;
    sheetState.open = false;
    sheetState.onConfirm = null;
    U.els.sheetWrap.hidden = true;
    document.body.classList.remove('sheet-open');

    if (opts.restoreFocus !== false && opener && document.contains(opener) &&
      typeof opener.focus === 'function') {
      try {
        opener.focus({ preventScroll: true });
      } catch (e) {
        /* opener was re-rendered away */
      }
    }
  }

  function onSheetClick(e) {
    if (e.target.closest('[data-sheet-close]')) {
      e.preventDefault();
      closeSheet();
      return;
    }

    var confirmBtn = e.target.closest('[data-sheet-confirm]');
    if (confirmBtn) {
      var fn = sheetState.onConfirm;
      U.buzz(12);
      closeSheet({ restoreFocus: false });
      if (fn) fn();
      return;
    }

    var movePlBtn = e.target.closest('[data-sheet-move-pl]');
    if (movePlBtn) {
      var dstPi = Number(movePlBtn.dataset.sheetMovePl);
      var fromPi = sheetState.pi;
      var fromRi = sheetState.ri;
      U.buzz(8);
      closeSheet({ restoreFocus: false });
      U.moveRowToPlaylist(fromPi, fromRi, dstPi);
      return;
    }

    var presetBtn = e.target.closest('[data-sheet-preset]');
    if (presetBtn) {
      var pid = presetBtn.dataset.sheetPreset;
      var targetPi = sheetState.pi;
      U.buzz(8);
      closeSheet({ restoreFocus: false });
      if (pid === 'all') U.addPresetPlaylist();
      else U.addPresetRow(targetPi, pid);
      return;
    }

    var actBtn = e.target.closest('[data-sheet-act]');
    if (!actBtn) return;

    var act = actBtn.dataset.sheetAct;
    var pi = sheetState.pi;
    var ri = sheetState.ri;

    if (act === 'pl-preset') {
      openPresetSheet(pi, null);
      return;
    }
    if (act === 'row-move-pl') {
      openMoveRowSheet(pi, ri);
      return;
    }
    if (act === 'pl-del' || act === 'row-del') {
      confirmDelete(act === 'pl-del' ? 'pl' : 'row', pi, ri);
      return;
    }

    U.buzz(8);
    closeSheet({ restoreFocus: false });
    performAction(act, pi, ri, null);
  }

  function trapSheetFocus(e) {
    var sheet = U.els.sheet;
    var items = sheet.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), ' +
      'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];

    if (!sheet.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function confirmDelete(kind, pi, ri) {
    var pl = U.state.playlists[pi];
    if (!pl) return;
    var isPl = kind === 'pl';
    var row = isPl ? null : pl.rows[ri];
    if (!isPl && !row) return;

    U.buzz(12);
    showSheet({
      title: isPl ? 'Delete playlist?' : 'Delete row?',
      sub: isPl ? pl.name : (row.name || ('Row ' + (ri + 1))),
      message: isPl
        ? 'Its ' + pl.rows.length + ' row(s) will be deleted too. This cannot be undone.'
        : 'The row will be removed from ' + pl.name + '. This cannot be undone.',
      confirmLabel: isPl ? 'Delete playlist' : 'Delete row',
      onConfirm: function () {
        if (isPl) U.dropPlaylist(pi);
        else U.dropRow(pi, ri);
      }
    });
  }

  function performAction(act, pi, ri, btn) {
    switch (act) {
      case 'pl-play':
        U.togglePlay(pi);
        break;
      case 'pl-eq':
        U.equalizePlaylist(pi);
        break;
      case 'pl-dup':
        U.duplicatePlaylist(pi);
        break;
      case 'pl-up':
        U.movePlaylist(pi, -1);
        break;
      case 'pl-down':
        U.movePlaylist(pi, 1);
        break;
      case 'pl-del':
        confirmDelete('pl', pi, 0);
        break;
      case 'pl-wav':
        U.exportPlaylist(pi);
        break;
      case 'pl-load':
        U.beginImport(pi);
        break;
      case 'row-add':
        U.addRow(pi, btn);
        break;
      case 'row-dup':
        U.duplicateRow(pi, ri);
        break;
      case 'row-del':
        confirmDelete('row', pi, ri);
        break;
      case 'row-up':
        U.moveRow(pi, ri, -1);
        break;
      case 'row-down':
        U.moveRow(pi, ri, 1);
        break;
      case 'row-save':
        U.saveRowConfig(pi, ri);
        break;
      case 'row-mode':
        U.setMode(pi, ri, btn.dataset.mode);
        break;
    }
  }

  U.isSheetOpen = isSheetOpen;
  U.openSheet = openSheet;
  U.openPresetSheet = openPresetSheet;
  U.closeSheet = closeSheet;
  U.onSheetClick = onSheetClick;
  U.trapSheetFocus = trapSheetFocus;
  U.confirmDelete = confirmDelete;
  U.performAction = performAction;
})(typeof globalThis !== 'undefined' ? globalThis : this);
