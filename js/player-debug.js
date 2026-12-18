// Temporary on-screen diagnostics for video load failures (remove once playback is stable).
(function () {
  var panel = null;
  var seen = {};
  var linkShown = {};

  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = 'player-debug';
    panel.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:55vh;overflow:auto;z-index:99999;background:#111;color:#eee;font:12px/1.5 monospace;padding:12px;border-top:2px solid #e50914;white-space:pre-wrap;word-break:break-all;user-select:text;-webkit-user-select:text;';
    var close = document.createElement('button');
    close.textContent = 'Close';
    close.style.cssText = 'float:right;margin-left:8px;padding:4px 10px;';
    close.onclick = function () { panel.remove(); panel = null; };
    var title = document.createElement('div');
    title.style.cssText = 'font-weight:bold;margin-bottom:6px;';
    title.textContent = 'Video debug v2 (send me a screenshot of this)';
    panel.appendChild(close);
    panel.appendChild(title);
    document.body.appendChild(panel);
    return panel;
  }

  function log(text) {
    var p = ensurePanel();
    var line = document.createElement('div');
    line.style.cssText = 'margin:6px 0;padding-top:6px;border-top:1px solid #333;';
    line.textContent = text;
    p.appendChild(line);
  }

  function logLink(rawUrl) {
    if (!rawUrl || linkShown[rawUrl]) return;
    linkShown[rawUrl] = true;
    var p = ensurePanel();
    var line = document.createElement('div');
    line.style.cssText = 'margin:6px 0;padding-top:6px;border-top:1px solid #333;';
    var a = document.createElement('a');
    a.href = rawUrl;
    a.target = '_blank';
    a.rel = 'noreferrer noopener';
    a.textContent = 'TAP HERE: open the video link directly (tell me what you see)';
    a.style.cssText = 'color:#4da3ff;font-weight:bold;text-decoration:underline;';
    line.appendChild(a);
    p.appendChild(line);
  }

  function sourceKind(src) {
    try {
      var u = new URL(src, location.origin);
      if (u.origin === location.origin) return 'local proxy';
      return 'direct CDN (' + u.hostname + ')';
    } catch (e) { return 'unknown'; }
  }

  function rawTarget(src) {
    try {
      var u = new URL(src, location.origin);
      if (u.origin === location.origin && /\/api\/proxy/.test(u.pathname)) return u.searchParams.get('url') || '';
      return u.toString();
    } catch (e) { return ''; }
  }

  var CODES = { 1: 'ABORTED', 2: 'NETWORK', 3: 'DECODE', 4: 'SRC_NOT_SUPPORTED' };

  document.addEventListener('error', function (event) {
    var v = event.target;
    if (!v || v.tagName !== 'VIDEO' || v.id !== 'video-player') return;
    var src = v.currentSrc || v.src || '';
    if (!src || seen[src]) return;
    seen[src] = true;

    var kind = sourceKind(src);
    var code = v.error ? v.error.code : 0;
    var head = '[' + kind + '] media error ' + code + ' ' + (CODES[code] || '');
    var raw = rawTarget(src);

    var u;
    try { u = new URL(src, location.origin); } catch (e) { log(head); return; }
    if (u.origin !== location.origin) {
      log(head + '\n(cross-origin source, cannot inspect response)');
      logLink(raw);
      return;
    }

    fetch(src, { headers: { Range: 'bytes=0-1' }, cache: 'no-store' })
      .then(function (res) {
        var type = res.headers.get('content-type') || '';
        var info = head + '\nHTTP ' + res.status + ' ' + res.statusText + '\ncontent-type: ' + type +
          '\nupstream host: ' + (res.headers.get('x-proxy-upstream-host') || '-');
        if (res.ok && /video|octet-stream/i.test(type)) {
          log(info + '\nProxy returned video bytes OK, so the file itself may be the problem.');
          logLink(raw);
          return;
        }
        return res.text().then(function (body) { log(info + '\nbody: ' + body.slice(0, 1200)); logLink(raw); });
      })
      .catch(function (err) { log(head + '\nfetch failed: ' + err.message); logLink(raw); });
  }, true);
})();
