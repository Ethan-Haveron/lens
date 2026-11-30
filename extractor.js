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

  function getPageWordCount() {
    if (!document.body) return 0;
    const clone = document.body.cloneNode(true);
    clone
      .querySelectorAll('script, style, noscript, svg, template, #lens-extension-host')
      .forEach((node) => node.remove());
    const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
    return text ? text.split(' ').filter(Boolean).length : 0;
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

  function computeReadability() {
    try {
      const rootEl =
        document.querySelector('article') ||
        document.querySelector('main') ||
        document.querySelector('[role="main"]') ||
        document.body;

      if (!rootEl) return { tooShort: true, wordCount: 0 };

      const clone = rootEl.cloneNode(true);
      clone
        .querySelectorAll(
          'script, style, noscript, svg, template, pre, code, nav, header, footer, aside, #lens-extension-host'
        )
        .forEach((node) => node.remove());

      // Pull paragraph/list copy when available so nav buttons don't skew sentence counts
      const blocks = Array.from(clone.querySelectorAll('p, li'))
        .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
        .filter((t) => t.split(' ').length >= 4);

      const rawText = blocks.length >= 2
        ? blocks.join('. ')
        : (clone.textContent || '').replace(/\s+/g, ' ').trim();

      const words = (rawText.match(/[A-Za-z0-9'-]+/g) || []).filter((w) => /[A-Za-z]/.test(w));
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
      return { xRobotsTag: '', status: null, unavailable: true };
    }
    try {
      const res = await fetch(window.location.href, {
        method: 'HEAD',
        credentials: 'same-origin',
        cache: 'no-store'
      });
      return {
        xRobotsTag: (res.headers.get('x-robots-tag') || '').trim(),
        status: res.status,
        unavailable: false
      };
    } catch {
      return { xRobotsTag: '', status: null, unavailable: true };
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
      vitals: getWebVitalsSnapshot(),
      headings,
      images,
      links,
      schemas: extractSchemas(),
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
