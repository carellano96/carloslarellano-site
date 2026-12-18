// Editor view: reveals the page's content model and lets visitors play editor.
// Text, images and order can all be changed. Everything stays in this tab,
// resets on refresh, and can never publish.
(function () {
  var root = document.documentElement;
  var btn = document.querySelector('.cms-toggle');
  if (!btn) return;

  function track(name, params) { try { if (window.gtag) window.gtag('event', name, params || {}); } catch (e) {} }
  function store(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function textOf(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }
  function label(el) { return el.getAttribute('data-field').split(' \u00b7 ')[0]; }

  // ---------- text fields ----------
  var EDITABLE = /(Short text|Long text|Rich text|Number)/;
  var fields = Array.prototype.slice.call(document.querySelectorAll('[data-field]'))
    .filter(function (el) { return EDITABLE.test(el.getAttribute('data-field')); });
  var originals = new Map();
  fields.forEach(function (el) { originals.set(el, el.innerHTML); });

  // ---------- media fields (single image) ----------
  var media = Array.prototype.slice.call(document.querySelectorAll('[data-field]'))
    .filter(function (el) { return / Media$/.test(el.getAttribute('data-field')) && el.querySelector('img'); })
    .map(function (el) {
      var img = el.querySelector('img');
      return { el: el, img: img, src: img.getAttribute('src'), srcset: img.getAttribute('srcset'), url: null };
    });

  var picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'image/png,image/jpeg,image/webp,image/gif';
  picker.hidden = true;
  document.body.appendChild(picker);
  var pickingFor = null;

  media.forEach(function (m) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cms-replace';
    b.textContent = 'Replace image';
    b.setAttribute('aria-label', 'Replace ' + label(m.el) + ' image');
    b.addEventListener('click', function (e) { e.preventDefault(); pickingFor = m; picker.value = ''; picker.click(); });
    m.el.appendChild(b);
  });

  // Uploads are treated as untrusted: the file's real bytes must be a PNG, JPEG,
  // GIF or WebP (SVG and everything else is refused), it must decode as an image
  // within sane limits, and what reaches the page is a fresh re-encoded copy,
  // pixels only, with all metadata and any smuggled payload left behind.
  var MAX_BYTES = 15 * 1024 * 1024, MAX_SIDE = 8000, MAX_PIXELS = 40e6, OUT_SIDE = 1600;
  function sniff(bytes) {
    var b = new Uint8Array(bytes);
    var at = function (i, arr) { return arr.every(function (v, k) { return b[i + k] === v; }); };
    if (at(0, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return 'png';
    if (at(0, [0xFF, 0xD8, 0xFF])) return 'jpeg';
    if (at(0, [0x47, 0x49, 0x46, 0x38])) return 'gif';
    if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return 'webp';
    return null;
  }
  function reject(msg) { toast(msg); }
  picker.addEventListener('change', function () {
    var f = picker.files && picker.files[0];
    var m = pickingFor;
    picker.value = '';
    if (!f || !m) return;
    if (f.size > MAX_BYTES) return reject('That image is over 15 MB. The media library says no.');
    f.slice(0, 16).arrayBuffer().then(function (head) {
      if (!sniff(head)) throw new Error('type');
      return createImageBitmap(f);
    }).then(function (bmp) {
      if (bmp.width > MAX_SIDE || bmp.height > MAX_SIDE || bmp.width * bmp.height > MAX_PIXELS) {
        bmp.close && bmp.close(); throw new Error('size');
      }
      var scale = Math.min(1, OUT_SIDE / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * scale));
      c.height = Math.max(1, Math.round(bmp.height * scale));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close && bmp.close();
      return new Promise(function (res, rej) {
        c.toBlob(function (blob) { blob ? res(blob) : rej(new Error('encode')); }, 'image/jpeg', 0.85);
      });
    }).then(function (clean) {
      if (m.url) URL.revokeObjectURL(m.url);
      m.url = URL.createObjectURL(clean);
      m.img.removeAttribute('srcset');
      m.img.src = m.url;
      refresh();
    }).catch(function (err) {
      reject(err && err.message === 'size'
        ? 'That image is too large to process. Try one under 8000 pixels on a side.'
        : 'Only PNG, JPEG, GIF or WebP images, please. That file didn\u2019t check out.');
    });
  });

  // ---------- reorderable entries ----------
  var groups = [];
  var seen = new Set();
  Array.prototype.forEach.call(document.querySelectorAll('[data-type]'), function (el) {
    var p = el.parentElement;
    if (!p || seen.has(p)) return;
    var kids = Array.prototype.filter.call(p.children, function (c) { return c.hasAttribute('data-type'); });
    if (kids.length < 2) return;
    seen.add(p);
    var last = kids[kids.length - 1];
    groups.push({ parent: p, original: kids.slice(), anchor: last.nextSibling });
  });

  function entryTitle(entry) {
    var t = entry.querySelector('[data-field^="title"]');
    return t ? textOf(t) : entry.getAttribute('data-type');
  }
  function entriesOf(g) {
    return Array.prototype.filter.call(g.parent.children, function (c) { return c.hasAttribute('data-type'); });
  }
  function moveEntry(entry, dir) {
    var g = groups.find(function (x) { return x.parent === entry.parentElement; });
    var list = entriesOf(g);
    var i = list.indexOf(entry);
    var j = i + dir;
    if (j < 0 || j >= list.length) return;
    if (dir < 0) g.parent.insertBefore(entry, list[j]);
    else g.parent.insertBefore(entry, list[j].nextSibling);
    refresh();
    var focusBtn = entry.querySelector(dir < 0 ? '.cms-up' : '.cms-down');
    if (focusBtn && !focusBtn.disabled) focusBtn.focus(); else entry.querySelector('.cms-grip').focus();
  }

  var dragging = null;
  groups.forEach(function (g) {
    g.original.forEach(function (entry) {
      var mv = document.createElement('div');
      mv.className = 'cms-move';
      mv.innerHTML =
        '<button type="button" class="cms-grip" draggable="true"><span aria-hidden="true">\u2807\u2807</span><span class="cms-grip-text">Drag</span></button>' +
        '<button type="button" class="cms-up"><span aria-hidden="true">\u2191</span></button>' +
        '<button type="button" class="cms-down"><span aria-hidden="true">\u2193</span></button>';
      entry.insertBefore(mv, entry.firstChild);
      var name = entryTitle(entry);
      mv.querySelector('.cms-grip').setAttribute('aria-label', 'Drag to reorder ' + name + ' (or use the arrow buttons)');
      mv.querySelector('.cms-up').setAttribute('aria-label', 'Move ' + name + ' up');
      mv.querySelector('.cms-down').setAttribute('aria-label', 'Move ' + name + ' down');
      mv.querySelector('.cms-up').addEventListener('click', function () { moveEntry(entry, -1); });
      mv.querySelector('.cms-down').addEventListener('click', function () { moveEntry(entry, 1); });

      var grip = mv.querySelector('.cms-grip');
      grip.addEventListener('dragstart', function (e) {
        dragging = entry;
        entry.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', name); e.dataTransfer.setDragImage(entry, 40, 40); } catch (x) {}
      });
      grip.addEventListener('dragend', function () {
        entry.classList.remove('is-dragging');
        document.querySelectorAll('.drop-before, .drop-after').forEach(function (n) { n.classList.remove('drop-before', 'drop-after'); });
        dragging = null;
        refresh();
      });
      entry.addEventListener('dragover', function (e) {
        if (!dragging || dragging === entry || dragging.parentElement !== entry.parentElement) return;
        e.preventDefault();
        var r = entry.getBoundingClientRect();
        var vertical = r.width > entry.parentElement.clientWidth * 0.6;
        var before = vertical ? (e.clientY < r.top + r.height / 2) : (e.clientX < r.left + r.width / 2);
        entry.classList.toggle('drop-before', before);
        entry.classList.toggle('drop-after', !before);
      });
      entry.addEventListener('dragleave', function () { entry.classList.remove('drop-before', 'drop-after'); });
      entry.addEventListener('drop', function (e) {
        if (!dragging || dragging === entry) return;
        e.preventDefault();
        var before = entry.classList.contains('drop-before');
        entry.classList.remove('drop-before', 'drop-after');
        entry.parentElement.insertBefore(dragging, before ? entry : entry.nextSibling);
        refresh();
      });
    });
  });

  // ---------- UI built once ----------
  var banner = document.createElement('div');
  banner.className = 'cms-banner';
  banner.setAttribute('role', 'status');
  banner.innerHTML = '<strong>Draft preview</strong> This page was edited in your browser. These aren\u2019t Carlos\u2019s words, and nothing here is published.';
  document.body.insertBefore(banner, document.body.firstChild);

  var bar = document.createElement('div');
  bar.className = 'cms-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Editor toolbar');
  bar.innerHTML =
    '<p class="cms-bar-status"><span class="cms-bar-dot" aria-hidden="true"></span><span class="cms-count" aria-live="polite"></span></p>' +
    '<div class="cms-bar-actions"><button type="button" class="cms-history-open">History</button><button type="button" class="cms-discard" disabled>Discard</button>' +
    '<button type="button" class="cms-publish">Publish</button></div>';
  document.body.appendChild(bar);
  var countEl = bar.querySelector('.cms-count');
  var discardBtn = bar.querySelector('.cms-discard');

  var toastEl = document.createElement('div');
  toastEl.className = 'cms-toast';
  toastEl.setAttribute('role', 'status');
  document.body.appendChild(toastEl);
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 3200);
  }

  var dlg = document.createElement('dialog');
  dlg.className = 'cms-dialog';
  dlg.setAttribute('aria-labelledby', 'cms-dialog-title');
  dlg.innerHTML =
    '<p class="cms-dialog-kicker">Publish pipeline</p>' +
    '<h2 id="cms-dialog-title">Publishing to production\u2026</h2>' +
    '<ol class="cms-checks"></ol>' +
    '<div class="cms-result" aria-live="polite"></div>' +
    '<div class="cms-dialog-actions"><button type="button" class="cms-close">Close</button></div>';
  document.body.appendChild(dlg);
  dlg.querySelector('.cms-close').addEventListener('click', function () { dlg.close(); });

  // ---------- state ----------
  function changes() {
    var list = [];
    fields.forEach(function (el) { if (el.innerHTML !== originals.get(el)) list.push({ kind: 'text', el: el }); });
    media.forEach(function (m) { if (m.url) list.push({ kind: 'media', el: m.el }); });
    groups.forEach(function (g) {
      var now = entriesOf(g);
      if (now.some(function (e, i) { return e !== g.original[i]; })) list.push({ kind: 'order', el: g.parent });
    });
    return list;
  }
  function refresh() {
    var c = changes();
    fields.forEach(function (el) { el.classList.toggle('is-dirty', el.innerHTML !== originals.get(el)); });
    media.forEach(function (m) { m.el.classList.toggle('is-dirty', !!m.url); });
    groups.forEach(function (g) {
      var now = entriesOf(g);
      now.forEach(function (e, i) {
        e.querySelector('.cms-up').disabled = i === 0;
        e.querySelector('.cms-down').disabled = i === now.length - 1;
      });
    });
    root.classList.toggle('has-draft', c.length > 0);
    discardBtn.disabled = c.length === 0;
    countEl.textContent = c.length === 0
      ? 'No changes yet. Edit text, replace images, or reorder entries.'
      : 'Draft \u00b7 ' + c.length + ' unpublished change' + (c.length === 1 ? '' : 's') + ' \u00b7 resets on refresh';
  }

  function setEditing(on) {
    root.classList.toggle('edit-mode', on);
    btn.setAttribute('aria-pressed', String(on));
    fields.forEach(function (el) {
      if (on) { el.setAttribute('contenteditable', 'true'); el.setAttribute('spellcheck', 'true'); }
      else { el.removeAttribute('contenteditable'); el.removeAttribute('spellcheck'); }
    });
    store('editorView', on ? '1' : '0');
    if (on) { hideHint(true); track('editor_view_open'); }
  }

  // Text editing is plain text only. Formatting commands, dropped content and
  // pasted HTML are refused, and a sanitizer strips anything that slips through
  // (unknown tags become plain text, attributes like on* and style are removed).
  var ALLOWED_INPUT = /^(insertText|insertReplacementText|insertCompositionText|insertParagraph|insertLineBreak|delete\w*|historyUndo|historyRedo)$/;
  var ALLOWED_TAGS = { P: 1, BR: 1, DIV: 1, SPAN: 1, STRONG: 1, EM: 1, B: 1, I: 1 };
  var MAX_FIELD = 5000, MAX_PASTE = 2000;
  function sanitize(el) {
    var nodes = el.querySelectorAll('*');
    for (var i = nodes.length - 1; i >= 0; i--) {
      var n = nodes[i];
      if (!ALLOWED_TAGS[n.tagName]) {
        n.replaceWith(document.createTextNode(n.textContent || ''));
        continue;
      }
      for (var j = n.attributes.length - 1; j >= 0; j--) {
        var name = n.attributes[j].name;
        if (name !== 'class' && name !== 'aria-hidden') n.removeAttribute(name);
      }
    }
    if ((el.textContent || '').length > MAX_FIELD) el.textContent = el.textContent.slice(0, MAX_FIELD);
  }
  fields.forEach(function (el) {
    el.addEventListener('beforeinput', function (e) {
      if (!ALLOWED_INPUT.test(e.inputType)) e.preventDefault();
      if (e.inputType === 'insertText' && e.data && (el.textContent || '').length + e.data.length > MAX_FIELD) e.preventDefault();
    });
    el.addEventListener('input', function () { sanitize(el); refresh(); });
    el.addEventListener('paste', function (e) {
      e.preventDefault();
      var text = ((e.clipboardData || window.clipboardData).getData('text/plain') || '').slice(0, MAX_PASTE);
      if (!text) return;
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      var r = sel.getRangeAt(0);
      if (!el.contains(r.commonAncestorContainer)) return;
      r.deleteContents();
      var t = document.createTextNode(text);
      r.insertNode(t);
      r.setStartAfter(t); r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
      sanitize(el); refresh();
    });
    el.addEventListener('drop', function (e) { e.preventDefault(); });
    el.addEventListener('dragover', function (e) { if (!dragging) e.preventDefault(); });
  });

  // While editing, links and linked cards shouldn't navigate away.
  document.addEventListener('click', function (e) {
    if (!root.classList.contains('edit-mode')) return;
    var a = e.target.closest('a');
    if (a && a.closest('[data-field], [data-type]')) e.preventDefault();
  }, true);

  discardBtn.addEventListener('click', function () {
    fields.forEach(function (el) { el.innerHTML = originals.get(el); });
    media.forEach(function (m) {
      if (m.url) { URL.revokeObjectURL(m.url); m.url = null; }
      m.img.setAttribute('src', m.src);
      if (m.srcset) m.img.setAttribute('srcset', m.srcset);
    });
    groups.forEach(function (g) {
      g.original.forEach(function (e) { g.parent.insertBefore(e, g.anchor); });
    });
    refresh();
    toast('Draft discarded. Back to the published version.');
  });

  // ---------- fake publish pipeline ----------
  function checks() {
    var c = changes();
    var empty = fields.filter(function (el) { return textOf(el) === ''; });
    var long = fields.filter(function (el) {
      return /Short text/.test(el.getAttribute('data-field')) && textOf(el).length > 90;
    });
    var nums = fields.filter(function (el) {
      return /Number/.test(el.getAttribute('data-field')) && !/\d/.test(textOf(el));
    });
    var swapped = media.filter(function (m) { return m.url; }).length;
    return [
      { name: 'Validating required fields', ok: empty.length === 0, msg: empty.length ? label(empty[0]) + ' is required' : '' },
      { name: 'Checking character limits', ok: long.length === 0, msg: long.length ? label(long[0]) + ' is over 90 characters (Short text)' : '' },
      { name: 'Checking number fields', ok: nums.length === 0, msg: nums.length ? label(nums[0]) + ' needs at least one number' : '' },
      { name: swapped ? 'Scanning ' + swapped + ' new image' + (swapped === 1 ? '' : 's') : 'Checking media', ok: true, msg: '' },
      { name: 'Running accessibility checks', ok: true, msg: '' },
      { name: 'Checking links', ok: true, msg: '' },
      { name: 'Requesting publish permission', ok: false, deny: true, changes: c.length }
    ];
  }

  function publish() {
    track('editor_publish_attempt', { changes: changes().length });
    var list = dlg.querySelector('.cms-checks');
    var result = dlg.querySelector('.cms-result');
    var title = dlg.querySelector('#cms-dialog-title');
    list.innerHTML = ''; result.innerHTML = '';
    title.textContent = 'Publishing to production\u2026';
    dlg.showModal();
    var steps = checks();
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var i = 0;
    (function next() {
      if (i >= steps.length || !dlg.open) return;
      var s = steps[i++];
      var li = document.createElement('li');
      li.className = s.ok ? 'ok' : (s.deny ? 'deny' : 'fail');
      li.innerHTML = '<span class="cms-check-icon" aria-hidden="true">' + (s.ok ? '\u2713' : '\u2715') + '</span><span></span>';
      li.lastChild.textContent = s.name + (s.msg ? ': ' + s.msg : '');
      list.appendChild(li);
      if (!s.ok && !s.deny) {
        title.textContent = 'Publish blocked by validation';
        result.innerHTML = '<p>Fix that field and try again. Every good QA gate says no at least once.</p>';
        return;
      }
      if (s.deny) {
        title.textContent = '403 \u00b7 Forbidden';
        result.innerHTML = '<p>Your role (<code>Visitor</code>) can\u2019t publish to production. Only Carlos can, after review.</p><p class="cms-result-note"></p>';
        result.querySelector('.cms-result-note').textContent = s.changes
          ? 'Your ' + s.changes + ' change' + (s.changes === 1 ? '' : 's') + ' will stay right here until you refresh. Nice work, though.'
          : 'You didn\u2019t change anything, but the pipeline appreciates the enthusiasm.';
        return;
      }
      setTimeout(next, reduce ? 0 : 420);
    })();
  }
  bar.querySelector('.cms-publish').addEventListener('click', publish);

  // ---------- revision history ----------
  // Snapshots of the real homepage at each milestone, rendered from the site's Git history.
  var HIST_BASE = (function () { var sc = document.querySelector('script[src$="cms.js"]'); try { return new URL('images/history/', sc ? sc.src : location.href).href; } catch (e) { return '/images/history/'; } })();
  var VERSIONS = [
    { id: 'v5', date: 'Dec 18, 2026', title: 'Simpler highlights', note: 'One stat and one sentence per project, matching frames and labels everywhere, and this Editor view.', current: true },
    { id: 'v4', date: 'Dec 17, 2026', title: 'Personal hero', note: 'A light hero with an intro, a new headline and a photo. The site starts to feel like a person.' },
    { id: 'v3', date: 'Dec 16, 2026', title: 'Ink and ultramarine', note: 'Goodbye, yellow. A new palette, plus real page screenshots in More work.' },
    { id: 'v2', date: 'Dec 15, 2026', title: 'Off Webflow, outcomes first', note: 'Rebuilt by hand as plain HTML. Work highlights now lead with results.' },
    { id: 'v1', date: 'Apr 18, 2026', title: 'The Webflow era', note: 'The original design, last published from Webflow. Yellow everywhere.' }
  ];
  var hdlg = document.createElement('dialog');
  hdlg.className = 'cms-dialog cms-history';
  hdlg.setAttribute('aria-labelledby', 'cms-history-title');
  hdlg.innerHTML =
    '<p class="cms-dialog-kicker">Revision history \u00b7 Home</p>' +
    '<h2 id="cms-history-title">Version history</h2>' +
    '<div class="cms-history-grid">' +
      '<ol class="cms-versions" aria-label="Published versions"></ol>' +
      '<div class="cms-version-detail">' +
        '<figure class="cms-version-shot"><img alt="" width="960" height="1200"><figcaption></figcaption></figure>' +
        '<div class="cms-restore-result" aria-live="polite"></div>' +
      '</div>' +
    '</div>' +
    '<div class="cms-dialog-actions"><button type="button" class="cms-restore">Restore this version</button><button type="button" class="cms-close">Close</button></div>';
  document.body.appendChild(hdlg);
  var vlist = hdlg.querySelector('.cms-versions');
  var vimg = hdlg.querySelector('.cms-version-shot img');
  var vcap = hdlg.querySelector('.cms-version-shot figcaption');
  var vresult = hdlg.querySelector('.cms-restore-result');
  var restoreBtn = hdlg.querySelector('.cms-restore');
  var selected = VERSIONS[0];
  VERSIONS.forEach(function (v) {
    var li = document.createElement('li');
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cms-version';
    b.setAttribute('aria-pressed', 'false');
    var tag = document.createElement('span'); tag.className = 'cms-version-id'; tag.textContent = v.id + (v.current ? ' \u00b7 Published' : '');
    var t = document.createElement('span'); t.className = 'cms-version-title'; t.textContent = v.title;
    var d = document.createElement('span'); d.className = 'cms-version-date'; d.textContent = v.date;
    b.appendChild(tag); b.appendChild(t); b.appendChild(d);
    b.addEventListener('click', function () { show(v); });
    li.appendChild(b); vlist.appendChild(li);
    v.btn = b;
  });
  function show(v) {
    selected = v;
    VERSIONS.forEach(function (x) { x.btn.setAttribute('aria-pressed', String(x === v)); });
    vimg.src = HIST_BASE + v.id + '.jpg';
    vimg.alt = 'The homepage as published on ' + v.date + ' (' + v.title + ')';
    vcap.textContent = v.note;
    vresult.textContent = '';
    restoreBtn.disabled = !!v.current;
    restoreBtn.textContent = v.current ? 'Current version' : 'Restore ' + v.id;
  }
  restoreBtn.addEventListener('click', function () {
    var v = selected;
    track('editor_restore_attempt', { version: v.id });
    vresult.innerHTML = '<ol class="cms-checks"></ol><p class="cms-restore-msg"></p>';
    var list = vresult.querySelector('.cms-checks'), msg = vresult.querySelector('.cms-restore-msg');
    var steps = [['Fetching ' + v.id + ' from history', true], ['Comparing ' + v.id + ' with the published version', true], ['Requesting publish permission', false]];
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches, i = 0;
    restoreBtn.disabled = true;
    (function next() {
      if (i >= steps.length || !hdlg.open) return;
      var s2 = steps[i++], li = document.createElement('li');
      li.className = s2[1] ? 'ok' : 'deny';
      li.innerHTML = '<span class="cms-check-icon" aria-hidden="true">' + (s2[1] ? '\u2713' : '\u2715') + '</span><span></span>';
      li.lastChild.textContent = s2[0];
      list.appendChild(li);
      if (!s2[1]) {
        msg.textContent = '403 \u00b7 Forbidden. Your role (Visitor) can\u2019t restore versions.' +
          (v.id === 'v1' || v.id === 'v2' ? ' Also, nobody is bringing the yellow back.' : ' Only Carlos can roll back production.');
        restoreBtn.disabled = false;
        return;
      }
      setTimeout(next, reduce ? 0 : 420);
    })();
  });
  hdlg.querySelector('.cms-close').addEventListener('click', function () { hdlg.close(); });
  bar.querySelector('.cms-history-open').addEventListener('click', function () { track('editor_history_open'); show(VERSIONS[0]); hdlg.showModal(); VERSIONS[0].btn.focus(); });

  // ---------- toggle + shortcut ----------
  btn.addEventListener('click', function () { setEditing(!root.classList.contains('edit-mode')); });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (e.key !== 'e' && e.key !== 'E') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (dlg.open || (typeof hdlg !== 'undefined' && hdlg.open)) return;
    setEditing(!root.classList.contains('edit-mode'));
  });

  // ---------- one-time nudge ----------
  var hint;
  function hideHint(remember) {
    if (hint) { hint.remove(); hint = null; }
    if (remember) store('cmsHintSeen', '1');
  }
  if (!read('cmsHintSeen')) {
    setTimeout(function () {
      if (root.classList.contains('edit-mode')) return;
      hint = document.createElement('div');
      hint.className = 'cms-hint';
      hint.setAttribute('role', 'status');
      hint.innerHTML = '<p><strong>Psst.</strong> This site has a CMS hiding in it. Press <kbd>E</kbd> or tap Editor view to see how it\u2019s built, and edit it.</p>' +
        '<button type="button" class="cms-hint-close" aria-label="Dismiss tip">\u00d7</button>';
      document.body.appendChild(hint);
      hint.querySelector('.cms-hint-close').addEventListener('click', function () { hideHint(true); });
    }, 2500);
  }

  setEditing(read('editorView') === '1');
  refresh();
})();
