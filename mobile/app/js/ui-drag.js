/* ============================================================
   Hertz Forge — mobile UI touch drag-to-reorder rows (§5.5)
   ------------------------------------------------------------
   Long-press (350ms) on a row header grabs the row without
   adding extra horizontal chrome at 320px. Moving >8px before
   the hold completes cancels the grab so normal scrolling stays
   unaffected. The row action sheet's Move up/down stays as the
   accessible button fallback.
   ============================================================ */
(function (global) {
  'use strict';

  var U = global.HFUI = global.HFUI || {};

  var HOLD_MS = 350;
  var MOVE_SLOP = 8;
  var EDGE_BAND = 56;
  var SCROLL_STEP = 10;

  var drag = null;
  var suppressClickUntil = 0;

  function isDragging() { return !!(drag && drag.active); }
  function shouldSuppressClick() { return Date.now() < suppressClickUntil; }

  function clearDropMarks() {
    if (!drag || !drag.rowsEl) return;
    var items = drag.rowsEl.querySelectorAll('article.row');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.remove('drop-before', 'drop-after');
    }
  }

  function updateTarget(clientY) {
    if (!drag || !drag.active || !drag.rowsEl) return;
    var items = drag.rowsEl.querySelectorAll('article.row');
    if (!items.length) return;

    var target = drag.fromRi;
    for (var i = 0; i < items.length; i++) {
      var rect = items[i].getBoundingClientRect();
      var mid = rect.top + rect.height / 2;
      if (clientY < mid) {
        target = i;
        break;
      }
      target = i;
    }

    drag.toRi = target;
    clearDropMarks();
    if (target !== drag.fromRi && items[target]) {
      items[target].classList.add(target < drag.fromRi ? 'drop-before' : 'drop-after');
    }
  }

  function stepAutoScroll() {
    if (!drag || !drag.active) return;
    var dockH = U.els.dock ? U.els.dock.getBoundingClientRect().height : 0;
    var topEdge = EDGE_BAND;
    var botEdge = window.innerHeight - dockH - EDGE_BAND;
    var dy = 0;

    if (drag.lastY < topEdge) dy = -SCROLL_STEP;
    else if (drag.lastY > botEdge) dy = SCROLL_STEP;

    if (dy !== 0) {
      window.scrollBy(0, dy);
      updateTarget(drag.lastY);
    }
    drag.raf = requestAnimationFrame(stepAutoScroll);
  }

  function beginDrag() {
    if (!drag || drag.active) return;
    drag.timer = 0;
    drag.active = true;
    U.buzz(12);
    document.body.classList.add('row-dragging');
    if (drag.rowEl) drag.rowEl.classList.add('dragging');
    try {
      if (drag.rowEl && typeof drag.rowEl.setPointerCapture === 'function') {
        drag.rowEl.setPointerCapture(drag.pointerId);
      }
    } catch (e) {
      /* pointer capture is optional */
    }
    updateTarget(drag.lastY);
    drag.raf = requestAnimationFrame(stepAutoScroll);
  }

  function cleanupDrag(commit) {
    if (!drag) return;
    var state = drag;
    drag = null;

    if (state.timer) clearTimeout(state.timer);
    if (state.raf) cancelAnimationFrame(state.raf);
    if (state.rowEl) state.rowEl.classList.remove('dragging');
    if (state.rowsEl) {
      var items = state.rowsEl.querySelectorAll('article.row');
      for (var i = 0; i < items.length; i++) {
        items[i].classList.remove('drop-before', 'drop-after');
      }
    }
    document.body.classList.remove('row-dragging');

    if (state.active) {
      suppressClickUntil = Date.now() + 250;
      if (commit && state.toRi !== state.fromRi) {
        U.buzz(8);
        U.moveRowTo(state.pi, state.fromRi, state.toRi);
      }
    }
  }

  function onPointerDown(e) {
    if (drag || U.isSheetOpen()) return;
    if (e.button != null && e.button !== 0) return;
    if (e.target.closest('input, button, select, textarea, label, a')) return;

    var head = e.target.closest('.row-head');
    if (!head) return;
    var rowEl = head.closest('article.row');
    if (!rowEl) return;

    var pi = Number(rowEl.dataset.pi);
    var ri = Number(rowEl.dataset.ri);
    var pl = U.state.playlists[pi];
    if (!pl || pl.rows.length < 2) return;

    drag = {
      pointerId: e.pointerId,
      pi: pi,
      fromRi: ri,
      toRi: ri,
      rowEl: rowEl,
      rowsEl: rowEl.closest('.rows'),
      startX: e.clientX,
      startY: e.clientY,
      lastY: e.clientY,
      active: false,
      timer: setTimeout(beginDrag, HOLD_MS),
      raf: 0
    };
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.lastY = e.clientY;

    if (!drag.active) {
      var dx = Math.abs(e.clientX - drag.startX);
      var dy = Math.abs(e.clientY - drag.startY);
      if (dx > MOVE_SLOP || dy > MOVE_SLOP) {
        cleanupDrag(false);
      }
      return;
    }

    e.preventDefault();
    updateTarget(e.clientY);
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    cleanupDrag(true);
  }

  function onPointerCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    cleanupDrag(false);
  }

  function bindRowDrag() {
    U.els.list.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    U.els.list.addEventListener('contextmenu', function (e) {
      if (drag) e.preventDefault();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drag) {
        e.preventDefault();
        cleanupDrag(false);
      }
    });
  }

  U.isDragging = isDragging;
  U.shouldSuppressClick = shouldSuppressClick;
  U.bindRowDrag = bindRowDrag;
})(typeof globalThis !== 'undefined' ? globalThis : this);
