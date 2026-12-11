// Lens — Real-World DOM Extractor
// Attaches window.__LENS_EXTRACT__ for on-demand inspection of the active document.

(() => {
  const WEAK_ANCHORS = new Set([
    'click here',
    'read more',
    'learn more',
    'here',
    'more',
    'link',
    'this',
    'continue reading',
    'see more'
  ]);

  function getMeta(selector) {
    const el = document.querySelector(selector);
    return el ? (el.getAttribute('content') || '').trim() : '';
  }

  function resolveUrl(raw) {
    if (!raw) return '';
    try {
      return new URL(raw, window.location.href).href;
    } catch {
      return raw;
    }
  }

  function normalizeUrlForCompare(url) {
    try {
      const u = new URL(url, window.location.href);
      u.hash = '';
      return u.href.replace(/\/$/, '');
    } catch {
      return (url || '').trim().replace(/\/$/, '');
    }
  }

  function isInsideLens(el) {
    return Boolean(el.closest('#lens-extension-host'));
  }

  function extractWords(text) {
    return (String(text || '').match(/[A-Za-z0-9'-]+/g) || []).filter((w) => /[A-Za-z]/.test(w));
  }

  function countWords(text) {
    return extractWords(text).length;
  }

  const NON_TEXT_TAGS = new Set(['script', 'style', 'noscript', 'template', 'svg']);
  const READABILITY_SKIP_TAGS = new Set([
    ...NON_TEXT_TAGS,
    'pre',
    'code',
    'nav',
    'header',
    'footer',
    'aside'
  ]);

  // Walk text nodes directly instead of cloning the tree. Cloning a large SPA
  // DOM (e.g. Pinterest search) can exhaust the stack; pruning skipped
  // subtrees here is both safer and faster.
  function forEachTextNode(el, skipTags, cb) {
    if (!el) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          return skipTags.has(node.localName) || node.id === 'lens-extension-host'
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === Node.TEXT_NODE) cb(node.nodeValue);
    }
  }

  function countWordsInElement(el) {
    let words = 0;
    forEachTextNode(el, NON_TEXT_TAGS, (text) => {
      words += countWords(text);
    });
    return words;
  }

  function collectReadableText(el) {
    const parts = [];
    forEachTextNode(el, READABILITY_SKIP_TAGS, (text) => {
      if (text && text.trim()) parts.push(text);
    });
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  function getPageWordCount() {
    return countWordsInElement(document.body);
  }

  function countSyllables(word) {
    const clean = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!clean) return 0;
    if (clean.length <= 3) return 1;
    const trimmed = clean
      .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
      .replace(/^y/, '');
    const groups = trimmed.match(/[aeiouy]{1,2}/g);
    return Math.max(1, groups ? groups.length : 1);
  }

  function pickReadabilityRoot() {
    if (!document.body) return null;

    // Rank top-level semantic containers only. Nested candidates (e.g. an
    // <article> inside <main>) add no information and would be counted twice.
    const containerSelector = 'main, [role="main"], article';
    const candidates = Array.from(document.querySelectorAll(containerSelector)).filter((el) => {
      if (isInsideLens(el)) return false;
      const parent = el.parentElement;
      return !(parent && parent.closest(containerSelector));
    });

    let rootEl = document.body;
    let bestWords = 0;
    for (const el of candidates) {
      const wc = countWordsInElement(el);
      if (wc > bestWords) {
        bestWords = wc;
        rootEl = el;
      }
    }

    // Trust a container only when it holds a real share of the page copy.
    // This keeps a thin <main> shell from hiding the actual article text.
    const bodyWords = countWordsInElement(document.body);
    if (bestWords < Math.max(30, bodyWords * 0.2)) {
      rootEl = document.body;
    }

    return rootEl;
  }

  function computeReadability() {
    try {
      const rootEl = pickReadabilityRoot();

      if (!rootEl) return { tooShort: true, wordCount: 0 };

      // Pull paragraph/list copy when available so nav buttons don't skew sentence counts
      const blocks = Array.from(rootEl.querySelectorAll('p, li'))
        .filter(
          (el) =>
            !el.closest(
              'nav, header, footer, aside, pre, code, svg, template, #lens-extension-host'
            )
        )
        .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
        .filter((t) => t.split(' ').length >= 4);

      const rawText =
        blocks.length >= 2 ? blocks.join('. ') : collectReadableText(rootEl);

      const words = extractWords(rawText);
      const wordCount = words.length;
      if (wordCount < 30) {
        return {
          tooShort: true,
          wordCount
        };
      }

      const sentences = rawText
        .split(/[.!?]+(?:\s|$)/)
        .map((s) => s.trim())
        .filter((s) => (s.match(/[A-Za-z]+/g) || []).length >= 2);
      const sentenceCount = Math.max(1, sentences.length);

      let syllables = 0;
      for (const w of words) {
        syllables += countSyllables(w);
      }

      const avgWps = wordCount / sentenceCount;
      const avgSpw = syllables / wordCount;

      const rawGrade = 0.39 * avgWps + 11.8 * avgSpw - 15.59;
      const grade = Math.max(1, Math.min(18, Math.round(rawGrade)));

      const rawEase = 206.835 - 1.015 * avgWps - 84.6 * avgSpw;
      const ease = Math.max(0, Math.min(100, Math.round(rawEase)));

      // Map grade 1..16 to gauge arc percentage 0.18..0.96
      const pct = Math.max(0.18, Math.min(0.96, (grade - 1) / 15));

      let tone = 'ok';
      let label = 'Clear & balanced';
      let pill = 'Web sweet spot';
      let desc = 'Ideal pacing for editorial articles and guides.';

      if (grade <= 6) {
        tone = 'ok';
        label = 'Easy read';
        pill = 'Effortless';
        desc = 'Short, conversational sentences anyone can scan fast.';
      } else if (grade <= 9) {
        tone = 'ok';
        label = 'Clear & balanced';
        pill = 'Web sweet spot';
        desc = 'Ideal pacing for editorial articles and guides.';
      } else if (grade <= 12) {
        tone = 'warn';
        label = 'Getting wordy';
        pill = 'Moderate';
        desc = 'Longer sentences — consider splitting a few paragraphs.';
      } else {
        tone = 'err';
        label = 'Dense & complex';
        pill = 'Hard read';
        desc = 'Heavy phrasing and long clauses slow readers down.';
      }

      return {
        tooShort: false,
        grade,
        ease,
        wps: Math.round(avgWps),
        pct,
        tone,
        label,
        pill,
        desc
      };
    } catch {
      return { tooShort: true, wordCount: 0 };
    }
  }

  // ---------------------------------------------------------------------------
  // Text Contrast Audit (WCAG AA)
  // Scans rendered text nodes, resolves the effective background behind each
  // one, and groups failures by colour + size so the panel shows styles rather
  // than hundreds of rows. Anything over an image/gradient is skipped because
  // the sampled colour would be a guess.
  // ---------------------------------------------------------------------------
  const CONTRAST_MAX_TEXT_NODES = 1500;

  function parseCssColor(value) {
    if (!value || value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const match = String(value).match(/rgba?\(([^)]+)\)/i);
    if (!match) return null;
    const parts = match[1]
      .split(/[\s,\/]+/)
      .filter(Boolean)
      .map((part) => (part.endsWith('%') ? parseFloat(part) / 100 : parseFloat(part)));
    if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
    return {
      r: parts[0],
      g: parts[1],
      b: parts[2],
      a: parts.length > 3 ? parts[3] : 1
    };
  }

  function rgbToHex(color) {
    const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
  }

  function compositeColors(fg, bg) {
    const alpha = fg.a + bg.a * (1 - fg.a);
    if (alpha <= 0) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / alpha,
      g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / alpha,
      b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / alpha,
      a: alpha
    };
  }

  function relativeLuminance(color) {
    const channel = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
  }

  function contrastRatio(a, b) {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function isLargeText(fontSize, fontWeight) {
    return fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
  }

  function resolveEffectiveBackground(el, styleCache) {
    const layers = [];
    let unknown = false;
    let node = el;

    while (node) {
      let cs = styleCache ? styleCache.get(node) : null;
      if (!cs) {
        cs = window.getComputedStyle(node);
        if (styleCache) styleCache.set(node, cs);
      }

      if (parseFloat(cs.opacity) < 0.99) unknown = true;
      if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') unknown = true;
      if (cs.backgroundImage && cs.backgroundImage !== 'none') unknown = true;
      if (cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text') unknown = true;

      const layer = parseCssColor(cs.backgroundColor);
      if (layer && layer.a > 0) {
        layers.push(layer);
        if (layer.a >= 0.999) {
          let acc = layer;
          for (let i = layers.length - 2; i >= 0; i -= 1) {
            acc = compositeColors(layers[i], acc);
          }
          return { color: acc, unknown };
        }
      }

      node = node.parentElement;
    }

    // No opaque ancestor — composite onto the default white canvas.
    let acc = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      acc = compositeColors(layers[i], acc);
    }
    return { color: acc, unknown };
  }

  function computeContrastAudit() {
    try {
      if (!document.body) {
        return {
          checked: 0,
          failing: 0,
          skipped: 0,
          groups: [],
          passRate: 1,
          truncated: false,
          cap: CONTRAST_MAX_TEXT_NODES
        };
      }

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (
            parent.closest(
              'script, style, noscript, template, svg, canvas, #lens-extension-host'
            )
          ) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const styleCache = new Map();
      const groups = new Map();
      let checked = 0;
      let failing = 0;
      let skipped = 0;
      let scanned = 0;
      let truncated = false;
      let node;

      while ((node = walker.nextNode())) {
        if (scanned >= CONTRAST_MAX_TEXT_NODES) {
          truncated = true;
          break;
        }
        scanned += 1;

        const el = node.parentElement;
        let cs = styleCache.get(el);
        if (!cs) {
          cs = window.getComputedStyle(el);
          styleCache.set(el, cs);
        }

        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
          continue;
        }

        if (cs.display !== 'contents') {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 1 || rect.height <= 1) continue; // visually hidden / sr-only
        }

        const fontSize = parseFloat(cs.fontSize) || 16;
        if (fontSize <= 0) continue;
        const fontWeight = parseInt(cs.fontWeight, 10) || 400;

        const fgRaw = parseCssColor(cs.color);
        if (!fgRaw || fgRaw.a === 0) continue;

        const bgInfo = resolveEffectiveBackground(el, styleCache);
        if (bgInfo.unknown) {
          skipped += 1;
          continue;
        }

        const fg = compositeColors(fgRaw, bgInfo.color);
        const ratio = contrastRatio(fg, bgInfo.color);
        const largeText = isLargeText(fontSize, fontWeight);
        const required = largeText ? 3 : 4.5;
        checked += 1;

        if (ratio + 0.001 >= required) continue;
        failing += 1;

        const key = [
          rgbToHex(fg),
          rgbToHex(bgInfo.color),
          Math.round(fontSize),
          largeText ? 'lg' : 'sm'
        ].join('|');

        const existing = groups.get(key);
        if (existing) {
          // One element can hold several text nodes; count it once per place.
          if (!existing.els.includes(el)) {
            existing.els.push(el);
            existing.count += 1;
          }
        } else {
          groups.set(key, {
            el,
            els: [el],
            fg: rgbToHex(fg),
            bg: rgbToHex(bgInfo.color),
            fontSize: Math.round(fontSize),
            fontWeight,
            ratio,
            required,
            largeText,
            sample: node.nodeValue.replace(/\s+/g, ' ').trim().slice(0, 60),
            count: 1
          });
        }
      }

      // Keep the list in page flow (top to bottom) rather than sorting by
      // severity, so the card reads in the same order as the page. Groups are
      // inserted in tree order; compareDocumentPosition guards the order for
      // anything that ends up out of sequence.
      const list = Array.from(groups.values()).sort((a, b) => {
        if (a.el === b.el) return a.ratio - b.ratio;
        const pos = a.el.compareDocumentPosition(b.el);
        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
        return a.ratio - b.ratio;
      });
      return {
        checked,
        failing,
        skipped,
        groups: list,
        passRate: checked ? (checked - failing) / checked : 1,
        truncated,
        cap: CONTRAST_MAX_TEXT_NODES
      };
    } catch {
      return {
        checked: 0,
        failing: 0,
        skipped: 0,
        groups: [],
        passRate: 1,
        truncated: false,
        cap: CONTRAST_MAX_TEXT_NODES,
        error: true
      };
    }
  }

  window.__LENS_CONTRAST__ = computeContrastAudit;

  // Core Web Vitals Collector (zero network requests, buffered PerformanceObserver)
  function initWebVitalsCollector() {
    if (window.__LENS_CWV_STATE__) return window.__LENS_CWV_STATE__;

    const cwv = {
      lcp: null,
      lcpElement: '',
      cls: 0,
      clsMeasured: false,
      inp: null,
      supported: typeof PerformanceObserver === 'function',
      listeners: new Set()
    };

    let clsSessionVal = 0;
    let clsSessionEntries = [];
    const inpByInteraction = new Map();

    function notify() {
      cwv.listeners.forEach((fn) => {
        try {
          fn(getWebVitalsSnapshot());
        } catch {}
      });
    }

    function describeElement(el) {
      if (!el || !el.tagName) return '';
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const cls =
        typeof el.className === 'string' && el.className.trim()
          ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
          : '';
      return `${tag}${id}${cls}`.slice(0, 40);
    }

    if (cwv.supported) {
      const supportedTypes = PerformanceObserver.supportedEntryTypes || [];

      if (supportedTypes.includes('largest-contentful-paint')) {
        try {
          const lcpObs = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const last = entries[entries.length - 1];
            if (!last) return;
            cwv.lcp = Math.round(last.startTime);
            cwv.lcpElement = describeElement(last.element);
            notify();
          });
          lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
        } catch {}
      }

      if (supportedTypes.includes('layout-shift')) {
        try {
          cwv.clsMeasured = true;
          const clsObs = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.hadRecentInput) continue;
              const first = clsSessionEntries[0];
              const prev = clsSessionEntries[clsSessionEntries.length - 1];
              if (
                clsSessionEntries.length &&
                entry.startTime - prev.startTime < 1000 &&
                entry.startTime - first.startTime < 5000
              ) {
                clsSessionVal += entry.value;
                clsSessionEntries.push(entry);
              } else {
                clsSessionVal = entry.value;
                clsSessionEntries = [entry];
              }
              if (clsSessionVal > cwv.cls) {
                cwv.cls = clsSessionVal;
              }
            }
            notify();
          });
          clsObs.observe({ type: 'layout-shift', buffered: true });
        } catch {}
      }

      if (supportedTypes.includes('event') || supportedTypes.includes('first-input')) {
        const recordInteractions = (entries, allowFallbackWithoutId) => {
          let changed = false;
          for (const entry of entries) {
            const dur = Math.max(0, Math.round(entry.duration || 0));
            if (entry.interactionId) {
              const prev = inpByInteraction.has(entry.interactionId)
                ? inpByInteraction.get(entry.interactionId)
                : -1;
              if (dur > prev) {
                inpByInteraction.set(entry.interactionId, dur);
                changed = true;
              }
            } else if (allowFallbackWithoutId && inpByInteraction.size === 0 && cwv.inp === null) {
              cwv.inp = dur;
              changed = true;
            }
          }
          if (changed) {
            if (inpByInteraction.size) {
              const sorted = Array.from(inpByInteraction.values()).sort((a, b) => b - a);
              // Approximate p98 INP (matches web-vitals heuristic for small interaction counts)
              const idx = Math.min(sorted.length - 1, Math.floor(sorted.length / 50));
              cwv.inp = sorted[idx];
            }
            notify();
          }
        };

        if (supportedTypes.includes('event')) {
          try {
            const inpObs = new PerformanceObserver((list) => {
              recordInteractions(list.getEntries(), false);
            });
            inpObs.observe({ type: 'event', buffered: true, durationThreshold: 16 });
          } catch {}
        }

        // Catch fast first interactions (< 104ms buffered / < 16ms live) that 'event' skips
        if (supportedTypes.includes('first-input')) {
          try {
            const fidObs = new PerformanceObserver((list) => {
              recordInteractions(list.getEntries(), true);
            });
            fidObs.observe({ type: 'first-input', buffered: true });
          } catch {}
        }
      }
    }

    window.__LENS_CWV_STATE__ = cwv;
    return cwv;
  }

  function getWebVitalsSnapshot() {
    const cwv = initWebVitalsCollector();

    // LCP assessment (Good <= 2500ms, Needs Work <= 4000ms)
    let lcpTone = 'idle';
    let lcpDisplay = '—';
    let lcpDetail = 'Waiting for largest contentful paint entry.';
    if (cwv.lcp !== null) {
      const secs = cwv.lcp / 1000;
      lcpDisplay = secs < 1 ? `${secs.toFixed(2)}s` : `${secs.toFixed(1)}s`;
      const elHint = cwv.lcpElement ? ` (${cwv.lcpElement})` : '';
      if (cwv.lcp <= 2500) {
        lcpTone = 'ok';
        lcpDetail = `Main content painted quickly${elHint}.`;
      } else if (cwv.lcp <= 4000) {
        lcpTone = 'warn';
        lcpDetail = `Slow main paint${elHint} — compress or preload hero assets.`;
      } else {
        lcpTone = 'err';
        lcpDetail = `Very slow main paint${elHint} — heavy asset or render-blocking script.`;
      }
    }

    // CLS assessment (Good <= 0.10, Needs Work <= 0.25)
    let clsTone = 'idle';
    let clsDisplay = '—';
    let clsDetail = 'Layout shift observer is not available in this browser.';
    if (cwv.clsMeasured) {
      const roundedCls = Math.round(cwv.cls * 1000) / 1000;
      clsDisplay = roundedCls.toFixed(2);
      if (roundedCls <= 0.1) {
        clsTone = 'ok';
        clsDetail = 'Stable layout — no noticeable visual jumps during load.';
      } else if (roundedCls <= 0.25) {
        clsTone = 'warn';
        clsDetail = 'Minor layout shift — check unsized images or webfont swap.';
      } else {
        clsTone = 'err';
        clsDetail = 'Visible page jumpiness — likely injected banner or missing width/height.';
      }
    }

    // INP assessment (Good <= 200ms, Needs Work <= 500ms)
    let inpTone = 'idle';
    let inpDisplay = '—';
    let inpDetail = 'Click or type on the page to measure interaction responsiveness.';
    if (cwv.inp !== null) {
      inpDisplay = `${cwv.inp}ms`;
      if (cwv.inp <= 200) {
        inpTone = 'ok';
        inpDetail = 'Clicks and taps respond quickly within Google target.';
      } else if (cwv.inp <= 500) {
        inpTone = 'warn';
        inpDetail = 'Slight input delay — check heavy event handlers on the main thread.';
      } else {
        inpTone = 'err';
        inpDetail = 'Noticeable lag after interacting — main thread is busy.';
      }
    }

    const tones = [lcpTone, clsTone, inpTone].filter((t) => t !== 'idle');
    let overallTone = 'idle';
    let overallLabel = 'Measuring';
    if (tones.includes('err')) {
      overallTone = 'err';
      overallLabel = 'Poor';
    } else if (tones.includes('warn')) {
      overallTone = 'warn';
      overallLabel = 'Needs work';
    } else if (tones.length > 0) {
      overallTone = 'ok';
      overallLabel = 'Passing';
    }

    return {
      overallTone,
      overallLabel,
      metrics: {
        lcp: {
          key: 'lcp',
          label: 'LCP',
          sub: 'Largest paint',
          val: lcpDisplay,
          raw: cwv.lcp,
          tone: lcpTone,
          target: '≤ 2.5s',
          detail: lcpDetail
        },
        cls: {
          key: 'cls',
          label: 'CLS',
          sub: 'Layout shift',
          val: clsDisplay,
          raw: cwv.clsMeasured ? cwv.cls : null,
          tone: clsTone,
          target: '≤ 0.10',
          detail: clsDetail
        },
        inp: {
          key: 'inp',
          label: 'INP',
          sub: 'Interaction',
          val: inpDisplay,
          raw: cwv.inp,
          tone: inpTone,
          target: '≤ 200ms',
          detail: inpDetail
        }
      }
    };
  }

  window.__LENS_GET_VITALS__ = getWebVitalsSnapshot;
  window.__LENS_ON_VITALS_UPDATE__ = function subscribeWebVitals(cb) {
    const cwv = initWebVitalsCollector();
    if (typeof cb === 'function') {
      cwv.listeners.add(cb);
      return () => cwv.listeners.delete(cb);
    }
    return () => {};
  };

  initWebVitalsCollector();

  window.__LENS_FETCH_HEADERS__ = async function fetchHeaderDirectives() {
    if (!/^https?:/i.test(window.location.href)) {
      return { xRobotsTag: '', status: null, unavailable: true, headers: {} };
    }
    try {
      const res = await fetch(window.location.href, {
        method: 'HEAD',
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const headers = {};
      try {
        res.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });
      } catch {}
      return {
        xRobotsTag: (res.headers.get('x-robots-tag') || '').trim(),
        status: res.status,
        unavailable: false,
        headers
      };
    } catch {
      return { xRobotsTag: '', status: null, unavailable: true, headers: {} };
    }
  };

  function getFaviconUrl() {
    const iconEl = document.querySelector(
      'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]'
    );
    if (iconEl && iconEl.getAttribute('href')) {
      return resolveUrl(iconEl.getAttribute('href'));
    }
    return `${window.location.origin}/favicon.ico`;
  }

  function extractSchemas() {
    const scripts = Array.from(
      document.querySelectorAll('script[type="application/ld+json"]')
    );
    const results = [];

    for (const script of scripts) {
      const raw = (script.textContent || '').trim();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        const items = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed['@graph'])
          ? parsed['@graph']
          : [parsed];

        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          const rawType = item['@type'];
          const type = Array.isArray(rawType)
            ? rawType.join(', ')
            : rawType || 'JSON-LD';
          results.push({
            type,
            json: JSON.stringify(item, null, 2)
          });
        }
      } catch {
        results.push({
          type: 'Invalid JSON-LD',
          json: raw
        });
      }
    }

    return results;
  }

  // --- Technology fingerprinting (local only, no network) -----------------

  function buildTechHaystack() {
    const parts = [];
    const push = (value) => {
      if (value) parts.push(String(value));
    };

    // Asset + embed URLs
    Array.from(document.querySelectorAll('script[src]')).slice(0, 400)
      .forEach((el) => push(el.getAttribute('src')));
    Array.from(document.querySelectorAll('link[href]')).slice(0, 400)
      .forEach((el) => push(el.getAttribute('href')));
    Array.from(document.querySelectorAll('iframe[src]')).slice(0, 200)
      .forEach((el) => push(el.getAttribute('src')));

    // Already-loaded resources (catches dynamically injected assets)
    try {
      performance.getEntriesByType('resource').slice(0, 600)
        .forEach((entry) => push(entry.name));
    } catch {}

    // Meta tags as `name=content` pairs (e.g. generator=WordPress 6.8)
    document.querySelectorAll('meta').forEach((el) => {
      const key = el.getAttribute('name') || el.getAttribute('property') || '';
      const value = el.getAttribute('content') || '';
      if (key || value) push(`${key}=${value}`);
    });

    // Inline scripts carry GTM/GA/Next/Nuxt config (budgeted to stay fast)
    let inlineBudget = 120000;
    document.querySelectorAll('script:not([src])').forEach((el) => {
      if (inlineBudget <= 0) return;
      const text = el.textContent || '';
      const slice = text.slice(0, inlineBudget);
      inlineBudget -= slice.length;
      push(slice);
    });

    // Root class hooks + a capped HTML sample for data-* / framework markers
    push(document.documentElement.className);
    if (document.body) push(document.body.className);
    try {
      push((document.documentElement.outerHTML || '').slice(0, 100000));
    } catch {}

    return parts.join('\n');
  }

  function extractTechVersion(rule, haystack, headers) {
    if (rule.version) {
      for (const entry of rule.version) {
        if (entry.where === 'header') {
          const value = headers && headers[entry.name];
          if (!value) continue;
          const match = String(value).match(entry.re);
          if (match && match[1]) return match[1];
        } else {
          const match = haystack.match(entry.re);
          if (match && match[1]) return match[1];
        }
      }
    }

    // WordPress plugins expose their real version through `?ver=` on assets
    if (rule.slug) {
      try {
        const re = new RegExp(
          `plugins/${rule.slug}/[^"'\\s>]*?(?:[?&]|&amp;)ver=([\\d.]+)`,
          'i'
        );
        const match = haystack.match(re);
        if (match) return match[1];
      } catch {}
    }

    return null;
  }

  function detectWpTheme(haystack) {
    const match = haystack.match(/\/wp-content\/themes\/([a-z0-9_-]+)\//i);
    if (!match) return null;
    const slug = match[1];
    const pretty = slug
      .split(/[-_]/)
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');

    let version = null;
    try {
      const re = new RegExp(
        `themes/${slug}/[^"'\\s>]*?(?:[?&]|&amp;)ver=([\\d.]+)`,
        'i'
      );
      const vm = haystack.match(re);
      if (vm) version = vm[1];
    } catch {}

    return { name: pretty || slug, version };
  }

  function detectTech(headers) {
    const rules = Array.isArray(window.__LENS_TECH_RULES__)
      ? window.__LENS_TECH_RULES__
      : [];
    const categories = Array.isArray(window.__LENS_TECH_CATEGORIES__)
      ? window.__LENS_TECH_CATEGORIES__
      : [];
    if (!rules.length) return { total: 0, groups: [] };

    const haystack = buildTechHaystack();
    const cookieNames = (document.cookie || '')
      .split(';')
      .map((cookie) => cookie.split('=')[0].trim())
      .filter(Boolean);
    const matched = new Map();

    for (const rule of rules) {
      let hit = null;

      if (rule.headers && headers) {
        for (const name of Object.keys(rule.headers)) {
          const value = headers[name];
          if (value && rule.headers[name].test(value)) {
            hit = {
              evidence: `${name}: ${String(value).replace(/\s+/g, ' ').slice(0, 60)}`,
              confidence: 'high'
            };
            break;
          }
        }
      }

      if (!hit && rule.selectors) {
        for (const selector of rule.selectors) {
          try {
            if (document.querySelector(selector)) {
              hit = { evidence: `DOM ${selector}`, confidence: 'high' };
              break;
            }
          } catch {}
        }
      }

      if (!hit && rule.html) {
        for (const re of rule.html) {
          const match = haystack.match(re);
          if (match) {
            hit = {
              evidence: match[0].replace(/\s+/g, ' ').slice(0, 80),
              confidence: 'high'
            };
            break;
          }
        }
      }

      if (!hit && rule.cookies) {
        for (const re of rule.cookies) {
          const cookie = cookieNames.find((name) => re.test(name));
          if (cookie) {
            hit = { evidence: `cookie ${cookie}`, confidence: 'possible' };
            break;
          }
        }
      }

      if (!hit) continue;

      matched.set(rule.name, {
        name: rule.name,
        category: rule.category,
        version: extractTechVersion(rule, haystack, headers),
        confidence: hit.confidence,
        evidence: hit.evidence
      });
    }

    // Add implied technologies (Next.js → React, plugins → WordPress)
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 10) {
      changed = false;
      for (const item of Array.from(matched.values())) {
        const rule = rules.find((r) => r.name === item.name);
        if (!rule || !rule.implies) continue;
        for (const implied of rule.implies) {
          if (matched.has(implied)) continue;
          const impliedRule = rules.find((r) => r.name === implied);
          matched.set(implied, {
            name: implied,
            category: impliedRule ? impliedRule.category : 'js',
            version: null,
            confidence: 'possible',
            evidence: `Implied by ${item.name}`
          });
          changed = true;
        }
      }
    }

    if (matched.has('WordPress')) {
      const theme = detectWpTheme(haystack);
      if (theme) matched.get('WordPress').theme = theme;
    }

    const groups = categories
      .map((category) => ({
        key: category.key,
        label: category.label,
        items: Array.from(matched.values())
          .filter((item) => item.category === category.key)
          .sort((a, b) => {
            if (a.confidence !== b.confidence) {
              return a.confidence === 'high' ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
          })
      }))
      .filter((group) => group.items.length);

    return { total: matched.size, groups };
  }

  window.__LENS_DETECT_TECH__ = detectTech;

  window.__LENS_EXTRACT__ = function extractPageData() {
    const currentUrl = window.location.href;
    const domain = window.location.hostname.replace(/^www\./, '') || window.location.hostname;
    const origin = window.location.origin;

    const title = (document.title || '').trim();
    const description = getMeta('meta[name="description"]');
    const robots =
      getMeta('meta[name="robots"]') ||
      getMeta('meta[name="googlebot"]') ||
      'index, follow';
    const isNoindex = /noindex/i.test(robots);

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    const canonicalRaw = canonicalEl ? (canonicalEl.getAttribute('href') || '').trim() : '';
    const canonical = canonicalRaw ? resolveUrl(canonicalRaw) : '';
    const canonicalStatus = !canonical
      ? 'missing'
      : normalizeUrlForCompare(canonical) === normalizeUrlForCompare(currentUrl)
      ? 'self'
      : 'other';

    const words = getPageWordCount();
    const readMins = Math.max(1, Math.round(words / 225));

    // Headings
    const headingNodes = Array.from(
      document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    ).filter((el) => !isInsideLens(el) && (el.textContent || '').trim().length > 0);

    const headings = headingNodes.map((el, idx) => {
      const level = Number(el.tagName.slice(1));
      const prevLevel = idx > 0 ? Number(headingNodes[idx - 1].tagName.slice(1)) : 0;
      return {
        el,
        tag: el.tagName,
        level,
        text: el.textContent.replace(/\s+/g, ' ').trim(),
        skipped: idx > 0 && level > prevLevel + 1
      };
    });

    // Images
    const imageNodes = Array.from(document.querySelectorAll('img')).filter(
      (el) => !isInsideLens(el)
    );
    const images = imageNodes.map((el) => {
      const hasAltAttr = el.hasAttribute('alt');
      const alt = hasAltAttr ? (el.getAttribute('alt') || '').trim() : '';
      const rawSrc =
        el.currentSrc ||
        el.getAttribute('src') ||
        el.getAttribute('data-src') ||
        el.getAttribute('data-lazy-src') ||
        '';
      const src = resolveUrl(rawSrc);
      const width = el.naturalWidth || Number(el.getAttribute('width')) || Math.round(el.getBoundingClientRect().width) || 0;
      const height = el.naturalHeight || Number(el.getAttribute('height')) || Math.round(el.getBoundingClientRect().height) || 0;

      return {
        el,
        src,
        alt,
        hasAltAttr,
        missingAlt: !hasAltAttr || alt === '',
        width,
        height
      };
    });

    // Links
    const currentHost = window.location.hostname.replace(/^www\./, '');
    const linkNodes = Array.from(document.querySelectorAll('a[href]')).filter((el) => {
      if (isInsideLens(el)) return false;
      const href = (el.getAttribute('href') || '').trim();
      return href && !/^(javascript:|mailto:|tel:|#)/i.test(href);
    });

    const links = linkNodes.map((el) => {
      const rawHref = (el.getAttribute('href') || '').trim();
      const href = resolveUrl(rawHref);
      let external = false;
      try {
        const linkHost = new URL(href).hostname.replace(/^www\./, '');
        external = Boolean(linkHost && linkHost !== currentHost);
      } catch {
        external = false;
      }

      const rel = (el.getAttribute('rel') || '').toLowerCase();
      const nofollow = /\bnofollow\b/.test(rel);
      const sponsored = /\bsponsored\b/.test(rel);
      const anchor =
        el.textContent.replace(/\s+/g, ' ').trim() ||
        el.getAttribute('aria-label') ||
        el.querySelector('img[alt]')?.getAttribute('alt') ||
        '(no text)';

      return {
        el,
        href,
        rawHref,
        anchor,
        external,
        nofollow,
        sponsored,
        weakAnchor: WEAK_ANCHORS.has(anchor.toLowerCase())
      };
    });

    // Open Graph & Twitter
    const ogImageRaw =
      getMeta('meta[property="og:image"]') ||
      getMeta('meta[name="twitter:image"]');

    return {
      url: currentUrl,
      displayUrl: currentUrl.replace(/^https?:\/\//, ''),
      domain,
      origin,
      favicon: getFaviconUrl(),
      title,
      description,
      canonical,
      canonicalStatus,
      robots,
      isNoindex,
      words,
      readMins,
      readability: computeReadability(),
      // Computed lazily by the overlay so scanAndRender stays cheap on non-Overview tabs.
      contrast: null,
      vitals: getWebVitalsSnapshot(),
      headings,
      images,
      links,
      schemas: extractSchemas(),
      tech: detectTech(null),
      og: {
        title: getMeta('meta[property="og:title"]') || getMeta('meta[name="twitter:title"]'),
        description:
          getMeta('meta[property="og:description"]') ||
          getMeta('meta[name="twitter:description"]'),
        image: resolveUrl(ogImageRaw),
        width: getMeta('meta[property="og:image:width"]'),
        height: getMeta('meta[property="og:image:height"]'),
        twitterCard: getMeta('meta[name="twitter:card"]')
      }
    };
  };
})();
