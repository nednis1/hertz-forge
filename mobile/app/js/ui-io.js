/* ============================================================
   Hertz Forge — mobile UI .hfc & WAV file I/O
   ============================================================ */
(function (global) {
  'use strict';

  var M = global.HFModel;
  var U = global.HFUI = global.HFUI || {};

  var busyExport = false;
  var importTarget = -1;

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 2000);
  }

  /* Inside the Android shell a blob download would be swallowed by the
     WebView, so the native bridge writes into Downloads instead. */
  function deliverFile(blob, name) {
    var bridge = global.AndroidBridge;
    if (bridge && typeof bridge.saveFile === 'function' && global.FileReader) {
      var reader = new FileReader();
      reader.onloadend = function () {
        var result = String(reader.result || '');
        var b64 = result.indexOf(',') >= 0 ? result.split(',')[1] : '';
        try {
          bridge.saveFile(name, blob.type || 'application/octet-stream', b64);
        } catch (e) {
          download(blob, name);
        }
      };
      reader.readAsDataURL(blob);
      return;
    }
    download(blob, name);
  }

  function saveRowConfig(pi, ri) {
    var row = U.state.playlists[pi].rows[ri];
    var blob = new Blob([JSON.stringify(M.rowToDict(row), null, 2)], { type: 'application/json' });
    deliverFile(blob, M.suggestedFilename(row));
    U.setStatus('Saved ' + M.suggestedFilename(row), 'ok');
  }

  function beginImport(pi) {
    importTarget = pi;
    U.els.file.value = '';
    U.els.file.click();
  }

  async function onFiles() {
    var files = Array.prototype.slice.call(U.els.file.files || []);
    if (!files.length) return;

    var state = U.state;
    var target = state.playlists[importTarget] || state.playlists[state.playlists.length - 1];
    if (!target) return;

    var added = 0;
    var failed = [];

    for (var i = 0; i < files.length; i++) {
      try {
        var text = await files[i].text();
        target.rows.push(M.parseConfig(text));
        added++;
      } catch (err) {
        failed.push(files[i].name + ': ' + err.message);
      }
    }

    M.renumber(target);
    U.saveNow();
    U.renderAll();
    U.pushUpdate(state.playlists.indexOf(target));

    if (added) {
      U.setStatus('Loaded ' + added + ' row(s) into ' + target.name +
        (failed.length ? ' · ' + failed.length + ' skipped' : ''), 'ok');
    } else {
      U.setStatus('Load failed — ' + failed.join('; '), 'error');
    }
  }

  async function exportPlaylist(pi) {
    if (busyExport) return;
    var pl = U.state.playlists[pi];
    busyExport = true;
    U.setStatus('Rendering ' + U.fmtTime(M.playbackDuration(pl)) + ' of audio…', 'busy');
    try {
      var blob = await U.player.renderWav(U.engineRows(pl), U.engineOpts(pl), U.state.masterVol / 100);
      var name = M.slug(pl.name) + '.wav';
      deliverFile(blob, name);
      U.setStatus('Exported ' + name + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB', 'ok');
    } catch (err) {
      U.setStatus('Export failed: ' + err.message, 'error');
    } finally {
      busyExport = false;
    }
  }

  U.saveRowConfig = saveRowConfig;
  U.beginImport = beginImport;
  U.onFiles = onFiles;
  U.exportPlaylist = exportPlaylist;
})(typeof globalThis !== 'undefined' ? globalThis : this);
