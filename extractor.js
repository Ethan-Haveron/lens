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
