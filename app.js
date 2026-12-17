/* ==========================================================================
   Creator Text Tools — app.js
   Every tool runs locally in the browser: no network calls, no uploads, no
   storage of the text you paste. Only the light/dark theme is remembered.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- Helpers ---------- */

  var $ = function (id) { return document.getElementById(id); };

  function fmtInt(v) {
    if (!isFinite(v)) return '0';
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(v);
  }

  function fmt1(v) {
    if (!isFinite(v)) return '0.0';
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
  }

  function fmtDuration(totalMinutes) {
    if (!isFinite(totalMinutes) || totalMinutes <= 0) return '0 sec';
    var sec = Math.round(totalMinutes * 60);
    if (sec < 60) return sec + ' sec';
    var min = Math.floor(sec / 60);
    var rest = sec % 60;
    if (min >= 60) {
      var hr = Math.floor(min / 60);
      var rm = min % 60;
      return rm === 0 ? hr + ' hr' : hr + ' hr ' + rm + ' min';
    }
    return rest === 0 ? min + ' min' : min + ' min ' + rest + ' sec';
  }

  var WORD_RE;
  try {
    WORD_RE = new RegExp('[\\p{L}\\p{N}]+(?:[\'\\u2019\\-][\\p{L}\\p{N}]+)*', 'gu');
  } catch (e) {
    WORD_RE = /[A-Za-z0-9]+(?:['\u2019-][A-Za-z0-9]+)*/g;
  }

  function getWords(text) {
    var m = text.match(WORD_RE);
    return m || [];
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    var ok = false;
    try {
      ta.select();
      ok = document.execCommand('copy');
    } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function flashNote(el, message) {
    if (!el) return;
    el.textContent = message;
    if (el._cttTimer) clearTimeout(el._cttTimer);
    el._cttTimer = setTimeout(function () { el.textContent = ''; }, 2200);
  }

  function flashButton(btn, ok) {
    if (!btn) return;
    var original = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', original);
    btn.textContent = ok ? 'Copied!' : 'Press Ctrl+C';
    if (btn._cttTimer) clearTimeout(btn._cttTimer);
    btn._cttTimer = setTimeout(function () { btn.textContent = original; }, 1800);
  }

  /* ---------- Theme ---------- */

  (function initTheme() {
    var root = document.documentElement;
    var toggle = $('theme-toggle');
    var label = $('theme-label');
    var stored = null;
    try { stored = localStorage.getItem('ctt-theme'); } catch (e) { /* storage blocked */ }

    var prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var theme = (stored === 'light' || stored === 'dark') ? stored : (prefersDark ? 'dark' : 'light');

    function apply(t) {
      root.setAttribute('data-theme', t);
      if (toggle) toggle.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      if (label) label.textContent = t === 'dark' ? 'Light' : 'Dark';
    }

    apply(theme);

    if (toggle) {
      toggle.addEventListener('click', function () {
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        apply(next);
        try { localStorage.setItem('ctt-theme', next); } catch (e) { /* ignore */ }
      });
    }
  })();

  /* ---------- Tabs (hash: #counter, #preview, #formatter, #slug) ---------- */

  (function initTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;

    function panelFor(tab) { return $(tab.getAttribute('aria-controls')); }

    function activate(tab, opts) {
      opts = opts || {};
      tabs.forEach(function (t) {
        var selected = t === tab;
        t.setAttribute('aria-selected', selected ? 'true' : 'false');
        t.tabIndex = selected ? 0 : -1;
        var p = panelFor(t);
        if (p) p.hidden = !selected;
      });
      if (opts.focus) tab.focus();
      if (opts.updateHash !== false) {
        try {
          var slug = tab.getAttribute('aria-controls').replace(/^panel-/, '');
          history.replaceState(null, '', '#' + slug);
        } catch (e) { /* file:// or blocked history API */ }
      }
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { activate(tab); });
      tab.addEventListener('keydown', function (e) {
        var idx = null;
        if (e.key === 'ArrowRight') idx = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') idx = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') idx = 0;
        else if (e.key === 'End') idx = tabs.length - 1;
        if (idx !== null) {
          e.preventDefault();
          activate(tabs[idx], { focus: true });
        }
      });
    });

    function syncFromHash() {
      var slug = (location.hash || '').replace(/^#/, '').toLowerCase();
      if (!slug) return;
      var match = tabs.filter(function (t) {
        return t.getAttribute('aria-controls') === 'panel-' + slug;
      })[0];
      if (match) activate(match, { updateHash: false });
    }

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
  })();

  /* ==========================================================================
     1. Word, Character & Reading Time Counter
     ========================================================================== */

  var STOP_WORDS = ('a about above after again against all am an and any are as at be because been before being below ' +
    'between both but by can did do does doing down during each few for from further had has have having he her here ' +
    'hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off ' +
    'on once only or other our ours ourselves out over own same she should so some such than that the their theirs ' +
    'them themselves then there these they this those through to too under until up very was we were what when where ' +
    'which while who whom why will with would you your yours yourself yourselves').split(/\s+/);

  var stopSet = {};
  STOP_WORDS.forEach(function (w) { stopSet[w] = true; });

  function countParagraphs(text) {
    var blocks = text.split(/\n+/).map(function (b) { return b.trim(); }).filter(function (b) { return b.length > 0; });
    return blocks;
  }

  function countSentences(text) {
    var parts = text.split(/[.!?\u2026]+/);
    var n = 0;
    parts.forEach(function (p) {
      if (getWords(p).length > 0) n++;
    });
    return n;
  }

  var counterState = { text: '' };

  function updateCounter() {
    var el = $('ct-text');
    if (!el) return;
    var text = el.value || '';
    counterState.text = text;

    var wordList = getWords(text);
    var wordCount = wordList.length;
    var charsWith = text.length;
    var charsWithout = text.replace(/\s/g, '').length;
    var blocks = countParagraphs(text);
    var sentenceCount = countSentences(text);

    var readingMin = wordCount / 200;
    var speakingMin = wordCount / 130;

    $('ct-reading').textContent = fmtDuration(readingMin);
    $('ct-reading-sub').textContent = wordCount === 0
      ? 'at 200 words per minute'
      : fmtInt(wordCount) + ' words at 200 words per minute';
    $('ct-words').textContent = fmtInt(wordCount);
    $('ct-chars').textContent = fmtInt(charsWith);
    $('ct-chars-sub').textContent = fmtInt(charsWithout) + ' without spaces';
    $('ct-sentences').textContent = fmtInt(sentenceCount);
    $('ct-sentences-sub').textContent = sentenceCount > 0
      ? fmt1(wordCount / sentenceCount) + ' words per sentence'
      : '0 words per sentence';
    $('ct-paragraphs').textContent = fmtInt(blocks.length);
    $('ct-speaking').textContent = fmtDuration(speakingMin);

    var longest = 0;
    blocks.forEach(function (b) {
      var n = getWords(b).length;
      if (n > longest) longest = n;
    });
    $('ct-longest').textContent = fmtInt(longest);

    // Word density
    var counts = {};
    wordList.forEach(function (w) {
      var key = w.toLowerCase();
      if (key.length < 2) return;
      if (stopSet[key] === true) return;
      counts[key] = (counts[key] || 0) + 1;
    });
    var ranked = Object.keys(counts).map(function (w) {
      return { word: w, count: counts[w] };
    }).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.word < b.word ? -1 : (a.word > b.word ? 1 : 0);
    }).slice(0, 5);

    var body = $('ct-topwords');
    if (body) {
      body.textContent = '';
      if (!ranked.length) {
        var row = document.createElement('tr');
        var cell = document.createElement('td');
        cell.colSpan = 3;
        cell.className = 'empty-cell';
        cell.textContent = wordCount === 0 ? 'Start typing to see the words you use most.' : 'No repeated meaningful words yet.';
        row.appendChild(cell);
        body.appendChild(row);
      } else {
        ranked.forEach(function (item) {
          var tr = document.createElement('tr');
          var tdWord = document.createElement('td');
          tdWord.textContent = item.word;
          var tdCount = document.createElement('td');
          tdCount.className = 'num';
          tdCount.textContent = fmtInt(item.count);
          var tdDensity = document.createElement('td');
          tdDensity.className = 'num';
          var density = wordCount > 0 ? (item.count / wordCount) * 100 : 0;
          tdDensity.textContent = fmt1(density) + '%';
          tr.appendChild(tdWord);
          tr.appendChild(tdCount);
          tr.appendChild(tdDensity);
          body.appendChild(tr);
        });
      }
    }

    // Text used by the copy button
    var lines = [
      'Words: ' + fmtInt(wordCount),
      'Characters: ' + fmtInt(charsWith) + ' (with spaces) / ' + fmtInt(charsWithout) + ' (without spaces)',
      'Sentences: ' + fmtInt(sentenceCount),
      'Paragraphs: ' + fmtInt(blocks.length),
      'Reading time: ' + fmtDuration(readingMin) + ' (200 wpm)',
      'Speaking time: ' + fmtDuration(speakingMin) + ' (130 wpm)'
    ];
    if (ranked.length) {
      lines.push('Top words: ' + ranked.map(function (item) {
        var density = wordCount > 0 ? (item.count / wordCount) * 100 : 0;
        return item.word + ' (' + item.count + ', ' + fmt1(density) + '%)';
      }).join(', '));
    }
    var dump = $('ct-stats-text');
    if (dump) dump.textContent = lines.join('\n');

    return { words: wordCount, charsWith: charsWith, charsWithout: charsWithout, readingMin: readingMin };
  }

  (function initCounter() {
    var input = $('ct-text');
    if (!input) return;
    input.addEventListener('input', updateCounter);
    updateCounter();

    var clearBtn = $('ct-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        input.value = '';
        updateCounter();
        input.focus();
      });
    }

    var copyBtn = $('ct-copy-stats');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var dump = $('ct-stats-text');
        var text = dump ? dump.textContent : '';
        copyText(text).then(function (ok) {
          flashNote($('ct-stats-note'), ok ? 'Stats copied to the clipboard.' : 'Could not reach the clipboard.');
        });
      });
    }
  })();

  /* ==========================================================================
     2. YouTube & Google SEO Previewer
     ========================================================================== */

  var YT_LIMIT = 100;
  var YT_MOBILE = 40;
  var YT_DESKTOP = 70;
  var GP_TITLE_LIMIT = 60;
  var GP_DESC_LIMIT = 160;

  function truncate(text, limit) {
    var t = String(text || '');
    if (t.length <= limit) return t;
    var cut = t.slice(0, limit);
    var lastSpace = cut.lastIndexOf(' ');
    if (lastSpace > limit * 0.6) cut = cut.slice(0, lastSpace);
    return cut.replace(/[\s,;:.\-]+$/, '') + '\u2026';
  }

  function setMeter(bar, status, length, limit, unitLabel) {
    if (bar) {
      var pct = limit > 0 ? Math.min(100, (length / limit) * 100) : 0;
      bar.style.width = pct + '%';
      bar.classList.toggle('is-warn', length > limit * 0.85 && length <= limit);
      bar.classList.toggle('is-over', length > limit);
    }
    if (status) {
      status.textContent = fmtInt(length) + ' / ' + limit + ' ' + (unitLabel || 'characters');
      status.classList.toggle('is-warn', length > limit * 0.85 && length <= limit);
      status.classList.toggle('is-over', length > limit);
    }
  }

  function updatePreview() {
    var titleEl = $('yp-title');
    if (!titleEl) return;

    var title = titleEl.value || '';
    var channel = ($('yp-channel') && $('yp-channel').value) || 'Your channel';

    $('yp-title-count').textContent = fmtInt(title.length) + ' / ' + YT_LIMIT;
    setMeter($('yp-title-bar'), $('yp-title-status'), title.length, YT_LIMIT, 'characters');

    var mt = $('yp-mobile-title');
    var dt = $('yp-desktop-title');
    if (mt) mt.textContent = title.length ? truncate(title, YT_MOBILE) : 'Your video title';
    if (dt) dt.textContent = title.length ? truncate(title, YT_DESKTOP) : 'Your video title';
    if ($('yp-mobile-sub')) $('yp-mobile-sub').textContent = channel + ' · 1.2K views · 2 days ago';
    if ($('yp-desktop-sub')) $('yp-desktop-sub').textContent = channel + ' · 1.2K views · 2 days ago';

    var gTitle = ($('gp-title') && $('gp-title').value) || '';
    var gDesc = ($('gp-desc') && $('gp-desc').value) || '';
    var gSite = ($('gp-site') && $('gp-site').value) || '';

    $('gp-title-count').textContent = fmtInt(gTitle.length) + ' / ' + GP_TITLE_LIMIT;
    $('gp-desc-count').textContent = fmtInt(gDesc.length) + ' / ' + GP_DESC_LIMIT;
    setMeter($('gp-title-bar'), $('gp-title-status'), gTitle.length, GP_TITLE_LIMIT, 'characters');
    setMeter($('gp-desc-bar'), $('gp-desc-status'), gDesc.length, GP_DESC_LIMIT, 'characters');

    if ($('gp-preview-site')) $('gp-preview-site').textContent = gSite || 'example.com';
    if ($('gp-preview-title')) $('gp-preview-title').textContent = truncate(gTitle, GP_TITLE_LIMIT) || 'Your page title';
    if ($('gp-preview-desc')) $('gp-preview-desc').textContent = truncate(gDesc, GP_DESC_LIMIT) || 'Your meta description.';

    var verdict = $('gp-verdict');
    if (verdict) {
      var notes = [];
      var overTitle = gTitle.length - GP_TITLE_LIMIT;
      var overDesc = gDesc.length - GP_DESC_LIMIT;
      verdict.classList.remove('is-warning', 'is-over');
      if (gTitle.length === 0 && gDesc.length === 0) {
        verdict.textContent = 'Write a page title and description to see the lengths.';
        verdict.classList.add('is-warning');
      } else if (overTitle > 0 && overDesc > 0) {
        notes.push('The title is ' + overTitle + ' characters over the limit and the description is ' + overDesc + ' over — both will be cut.');
        verdict.classList.add('is-over');
      } else if (overTitle > 0) {
        notes.push('The title is ' + overTitle + ' characters over the limit, so Google will cut it.');
        verdict.classList.add('is-warning');
      } else if (overDesc > 0) {
        notes.push('The description is ' + overDesc + ' characters over the limit, so the end will be cut.');
        verdict.classList.add('is-warning');
      } else {
        notes.push('Both lengths are good — nothing important will be cut.');
      }
      if (gTitle.length > 0 && gTitle.length < 25) {
        notes.push('A title under 25 characters leaves room for search words unused.');
      }
      if (gDesc.length > 0 && gDesc.length < 70) {
        notes.push('A description under 70 characters is short for a search result.');
      }
      if (title.length > YT_LIMIT) {
        notes.push('The YouTube title is ' + (title.length - YT_LIMIT) + ' characters over the 100 allowed.');
        verdict.classList.add('is-over');
      }
      verdict.textContent = notes.join(' ');
    }

    var dump = $('pv-copy-text');
    if (dump) {
      dump.textContent = 'YouTube title (' + title.length + '/' + YT_LIMIT + '): ' + title + '\n' +
        'Google title (' + gTitle.length + '/' + GP_TITLE_LIMIT + '): ' + gTitle + '\n' +
        'Meta description (' + gDesc.length + '/' + GP_DESC_LIMIT + '): ' + gDesc;
    }
  }

  (function initPreview() {
    var ids = ['yp-title', 'yp-channel', 'gp-title', 'gp-desc', 'gp-site'];
    var found = false;
    ids.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      found = true;
      el.addEventListener('input', updatePreview);
    });
    if (found) updatePreview();

    var copyBtn = $('pv-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var dump = $('pv-copy-text');
        copyText(dump ? dump.textContent : '').then(function (ok) {
          flashNote($('pv-copy-note'), ok ? 'Title and description copied.' : 'Could not reach the clipboard.');
        });
      });
    }
  })();

  /* ==========================================================================
     3. Case Converter & Text Cleaner
     ========================================================================== */

  var SMALL_WORDS = ('a an and as at but by en for if in into nor of on onto or over per so the to up via vs with from').split(/\s+/);
  var smallSet = {};
  SMALL_WORDS.forEach(function (w) { smallSet[w] = true; });

  function toTitleCase(text) {
    var tokens = text.split(/(\s+)/);
    var wordIdx = 0;
    var totalWords = 0;
    tokens.forEach(function (t) { if (t && !/^\s+$/.test(t)) totalWords++; });
    var afterBreak = true;

    return tokens.map(function (token) {
      if (!token) return token;
      if (/^\s+$/.test(token)) {
        if (token.indexOf('\n') !== -1) afterBreak = true;
        return token;
      }
      var isFirst = wordIdx === 0;
      var isLast = wordIdx === totalWords - 1;
      wordIdx++;
      var lower = token.toLowerCase();
      var bare = lower.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
      var startingSentence = afterBreak;
      afterBreak = /[.!?\u2026:;]$/.test(token);
      var capitalize = isFirst || isLast || startingSentence || smallSet[bare] !== true;
      if (!capitalize) return lower;
      return lower.replace(/[a-z0-9\u00c0-\u024f]/, function (ch) { return ch.toUpperCase(); });
    }).join('');
  }

  function toSentenceCase(text) {
    var lower = text.toLowerCase();
    return lower.replace(/(^|[.!?\u2026]\s+|\n\s*)([a-z\u00e0-\u024f])/g, function (m, pre, ch) {
      return pre + ch.toUpperCase();
    });
  }

  function removeLineBreaks(text) {
    return text.replace(/\r\n?/g, '\n').replace(/\s*\n+\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
  }

  function removeDuplicateLines(text) {
    var seen = {};
    return text.replace(/\r\n?/g, '\n').split('\n').filter(function (line) {
      var key = line.trim();
      if (key === '') return true;
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    }).join('\n');
  }

  function tidySpaces(text) {
    return text.replace(/\r\n?/g, '\n').split('\n').map(function (line) {
      return line.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:!?\u2026])/g, '$1').replace(/[ \t]+$/, '');
    }).join('\n');
  }

  function removeEmptyLines(text) {
    return text.replace(/\r\n?/g, '\n').split('\n').filter(function (line) {
      return line.trim() !== '';
    }).join('\n');
  }

  function updateFormatterCount() {
    var out = $('fc-output');
    var count = $('fc-count');
    if (!out || !count) return;
    var text = out.value || '';
    count.textContent = fmtInt(getWords(text).length) + ' words · ' + fmtInt(text.length) + ' characters';
  }

  function runFormat(fn, message) {
    var input = $('fc-input');
    var out = $('fc-output');
    if (!input || !out) return;
    var source = input.value || '';
    if (source.trim() === '') {
      out.value = '';
      flashNote($('fc-copy-note'), 'Add some text on the left first.');
      updateFormatterCount();
      return;
    }
    out.value = fn(source);
    updateFormatterCount();
    flashNote($('fc-copy-note'), message);
  }

  (function initFormatter() {
    var map = {
      'fc-upper': [function (t) { return t.toUpperCase(); }, 'Converted to UPPERCASE.'],
      'fc-lower': [function (t) { return t.toLowerCase(); }, 'Converted to lowercase.'],
      'fc-title': [toTitleCase, 'Converted to Title Case.'],
      'fc-sentence': [toSentenceCase, 'Converted to sentence case.'],
      'fc-unwrap': [removeLineBreaks, 'Line breaks removed.'],
      'fc-dedupe': [removeDuplicateLines, 'Duplicate lines removed.'],
      'fc-spaces': [tidySpaces, 'Extra spaces tidied.'],
      'fc-empty': [removeEmptyLines, 'Empty lines removed.']
    };

    Object.keys(map).forEach(function (id) {
      var btn = $(id);
      if (!btn) return;
      btn.addEventListener('click', function () {
        runFormat(map[id][0], map[id][1]);
      });
    });

    var copyBtn = $('fc-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var out = $('fc-output');
        var text = out ? out.value : '';
        if (!text) {
          flashNote($('fc-copy-note'), 'Nothing to copy yet — choose an action first.');
          return;
        }
        copyText(text).then(function (ok) {
          flashNote($('fc-copy-note'), ok ? 'Result copied to the clipboard.' : 'Could not reach the clipboard.');
        });
      });
    }

    var clearBtn = $('fc-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        var input = $('fc-input');
        var out = $('fc-output');
        if (input) { input.value = ''; input.focus(); }
        if (out) out.value = '';
        updateFormatterCount();
      });
    }

    var applyBtn = $('fc-apply');
    if (applyBtn) {
      applyBtn.addEventListener('click', function () {
        var input = $('fc-input');
        var out = $('fc-output');
        if (!input || !out) return;
        if (!out.value) {
          flashNote($('fc-copy-note'), 'Choose an action first — there is no result to move.');
          return;
        }
        input.value = out.value;
        updateFormatterCount();
        flashNote($('fc-copy-note'), 'Moved into the text box. Try another action from here.');
      });
    }

    var input = $('fc-input');
    if (input) input.addEventListener('input', function () { updateFormatterCount(); });
    updateFormatterCount();
  })();

  /* ==========================================================================
     4. URL Slug & Hashtag Builder
     ========================================================================== */

  var SLUG_STOP = ('a an and are as at be but by for from how in into is it its of on or over the to was were what when where which who why with your you').split(/\s+/);
  var slugStopSet = {};
  SLUG_STOP.forEach(function (w) { slugStopSet[w] = true; });

  function buildSlug() {
    var titleEl = $('slug-title');
    if (!titleEl) return;
    var raw = titleEl.value || '';
    var maxEl = $('slug-max');
    var max = maxEl ? parseInt(maxEl.value, 10) : 60;
    if (!isFinite(max) || max < 10) max = 60;
    if (max > 120) max = 120;

    var lowerEl = $('slug-lower');
    var useLower = !lowerEl || lowerEl.checked;
    var stopEl = $('slug-stopwords');
    var dropShort = !stopEl || stopEl.checked;

    var base = raw.normalize ? raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '') : raw;
    base = base.replace(/&/g, ' and ').replace(/['\u2019\u2018]/g, '');
    if (useLower) base = base.toLowerCase();

    var words = base.split(/[^0-9A-Za-z\u00c0-\u024f]+/).filter(function (w) { return w.length > 0; });
    if (dropShort && words.length > 1) {
      words = words.filter(function (w, i) {
        var key = w.toLowerCase();
        if (i === 0) return true;
        return slugStopSet[key] !== true;
      });
    }

    var slug = '';
    for (var i = 0; i < words.length; i++) {
      var candidate = slug ? slug + '-' + words[i] : words[i];
      if (candidate.length > max) break;
      slug = candidate;
    }
    if (!slug && words.length) slug = words[0].slice(0, max);

    var out = $('slug-out');
    if (out) out.value = slug;

    var lengthEl = $('slug-length');
    if (lengthEl) {
      lengthEl.textContent = fmtInt(slug.length) + ' / ' + max + ' characters';
      lengthEl.classList.toggle('is-over', slug.length > max);
    }
    if ($('slug-title-count')) $('slug-title-count').textContent = fmtInt(raw.length) + ' characters';

    var hint = $('slug-hint');
    if (hint) {
      if (!raw.trim()) {
        hint.textContent = 'Aim for three to six meaningful words; hyphens, never underscores or spaces.';
      } else if (!slug) {
        hint.textContent = 'No Latin letters or numbers found — write the headline in English to get a slug.';
      } else if (words.join('-').length > max) {
        hint.textContent = 'Shortened to fit ' + max + ' characters at a word boundary.';
      } else {
        hint.textContent = 'Aim for three to six meaningful words; hyphens, never underscores or spaces.';
      }
    }
  }

  var JUNK_RE;
  try {
    JUNK_RE = new RegExp('[^\\p{L}\\p{N}_]+', 'gu');
  } catch (e) {
    JUNK_RE = /[^A-Za-z0-9_]+/g;
  }

  function stripJunk(value) {
    return String(value).replace(/^#+/, '').replace(JUNK_RE, '');
  }

  var hashtagMode = 'tags';

  function updateHashtags() {
    var input = $('ht-input');
    var out = $('ht-out');
    if (!input || !out) return;
    var raw = (input.value || '').replace(/[\u2018\u2019]/g, "'");
    var parts = [];
    raw.split(/[,\n;]+/).forEach(function (chunk) {
      var piece = chunk.trim();
      if (!piece) return;
      // A pasted run of hashtags ("#a #b #c") is split on its spaces.
      if (/#\S+\s+#/.test(piece)) {
        piece.split(/\s+/).forEach(function (w) { if (w) parts.push(w); });
      } else {
        parts.push(piece);
      }
    });

    var seen = {};
    var result = [];

    if (hashtagMode === 'tags') {
      parts.forEach(function (item) {
        var cleaned = stripJunk(item);
        if (!cleaned) return;
        var key = cleaned.toLowerCase();
        if (seen[key]) return;
        seen[key] = true;
        result.push('#' + cleaned);
      });
    } else {
      raw.split(/[\s,]+/).forEach(function (item) {
        var cleaned = stripJunk(item);
        if (!cleaned) return;
        var key = cleaned.toLowerCase();
        if (seen[key]) return;
        seen[key] = true;
        result.push(cleaned);
      });
    }

    out.value = hashtagMode === 'tags' ? result.join(' ') : result.join(', ');

    var countEl = $('ht-count');
    if (countEl) {
      var unit = hashtagMode === 'tags' ? (result.length === 1 ? 'hashtag' : 'hashtags') : (result.length === 1 ? 'keyword' : 'keywords');
      countEl.textContent = fmtInt(result.length) + ' ' + unit;
    }
    if ($('ht-input-label')) {
      $('ht-input-label').textContent = hashtagMode === 'tags'
        ? 'Keywords, separated by commas'
        : 'Hashtags or tags, separated by spaces or commas';
    }
  }

  (function initSlug() {
    ['slug-title', 'slug-max'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', buildSlug);
    });
    ['slug-stopwords', 'slug-lower'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', buildSlug);
    });
    if ($('slug-title')) buildSlug();

    var copyBtn = $('slug-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var out = $('slug-out');
        var text = out ? out.value : '';
        if (!text) {
          flashButton(copyBtn, false);
          return;
        }
        copyText(text).then(function (ok) { flashButton(copyBtn, ok); });
      });
    }

    var modeTags = $('ht-mode-tags');
    var modeWords = $('ht-mode-words');
    function setMode(mode) {
      hashtagMode = mode;
      if (modeTags) modeTags.setAttribute('aria-pressed', mode === 'tags' ? 'true' : 'false');
      if (modeWords) modeWords.setAttribute('aria-pressed', mode === 'words' ? 'true' : 'false');
      updateHashtags();
    }
    if (modeTags) modeTags.addEventListener('click', function () { setMode('tags'); });
    if (modeWords) modeWords.addEventListener('click', function () { setMode('words'); });

    var htInput = $('ht-input');
    if (htInput) htInput.addEventListener('input', updateHashtags);
    updateHashtags();

    var htCopy = $('ht-copy');
    if (htCopy) {
      htCopy.addEventListener('click', function () {
        var out = $('ht-out');
        var text = out ? out.value : '';
        if (!text) {
          flashNote($('ht-copy-note'), 'Nothing to copy yet — add a keyword first.');
          return;
        }
        copyText(text).then(function (ok) {
          flashNote($('ht-copy-note'), ok ? 'Copied to the clipboard.' : 'Could not reach the clipboard.');
        });
      });
    }

    var htClear = $('ht-clear');
    if (htClear) {
      htClear.addEventListener('click', function () {
        if (htInput) { htInput.value = ''; htInput.focus(); }
        updateHashtags();
      });
    }
  })();

  /* ---------- Year in the footer ---------- */

  (function setYear() {
    var y = $('year');
    if (y) y.textContent = String(new Date().getFullYear());
  })();

})();
