// Lens — Floating Shadow DOM Overlay Controller
// Dark-only theme, zero host-CSS leakage.

(() => {
  const HOST_ID = 'lens-extension-host';
  const PAGE_STYLE_ID = 'lens-page-highlight-styles';

  const existingHost = document.getElementById(HOST_ID);
  if (existingHost) {
    if (typeof window.__LENS_TOGGLE__ === 'function') {
      window.__LENS_TOGGLE__();
      return;
    }
    // Stale host left behind after reloading the extension in chrome://extensions
    existingHost.remove();
  }

  // Inject lightweight host-page styles solely for scroll-to-element flashes & link highlights.
  // These page-level tokens mirror the design-system highlight tokens in tokens.css,
  // since host-page rules live outside the shadow root.
  if (!document.getElementById(PAGE_STYLE_ID)) {
    const pageStyle = document.createElement('style');
    pageStyle.id = PAGE_STYLE_ID;
    pageStyle.textContent = `
      :root {
        --lens-highlight: #5aa2f0;
        --lens-highlight-width: 2px;
        --lens-highlight-fill: rgba(90, 162, 240, 0.38);
        --lens-highlight-ring: rgba(0, 0, 0, 0.72);
        --lens-highlight-ring-width: 6px;
        --lens-highlight-radius: 6px;
        --lens-highlight-duration: 320ms;
        --lens-highlight-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
      }
      .lens-page-flash {
        outline: var(--lens-highlight-width) solid var(--lens-highlight) !important;
        outline-offset: var(--lens-highlight-width) !important;
        border-radius: var(--lens-highlight-radius) !important;
        background-color: var(--lens-highlight-fill) !important;
        box-shadow: 0 0 0 var(--lens-highlight-ring-width) var(--lens-highlight-ring) !important;
        transition:
          background-color var(--lens-highlight-duration) var(--lens-highlight-ease),
          outline-color var(--lens-highlight-duration) var(--lens-highlight-ease),
          box-shadow var(--lens-highlight-duration) var(--lens-highlight-ease) !important;
      }
      .lens-highlight-links a[data-lens-nofollow="true"] {
        background: var(--lens-highlight-fill) !important;
        outline: var(--lens-highlight-width) dashed var(--lens-highlight) !important;
        outline-offset: var(--lens-highlight-width) !important;
        border-radius: var(--lens-highlight-radius) !important;
        box-shadow: 0 0 0 var(--lens-highlight-ring-width) var(--lens-highlight-ring) !important;
        transition:
          background-color var(--lens-highlight-duration) var(--lens-highlight-ease),
          outline-color var(--lens-highlight-duration) var(--lens-highlight-ease),
          box-shadow var(--lens-highlight-duration) var(--lens-highlight-ease) !important;
      }
      .lens-highlight-links a[data-lens-ext="true"]:not([data-lens-nofollow="true"]) {
        background: var(--lens-highlight-fill) !important;
        outline: var(--lens-highlight-width) solid var(--lens-highlight) !important;
        outline-offset: var(--lens-highlight-width) !important;
        border-radius: var(--lens-highlight-radius) !important;
        box-shadow: 0 0 0 var(--lens-highlight-ring-width) var(--lens-highlight-ring) !important;
        transition:
          background-color var(--lens-highlight-duration) var(--lens-highlight-ease),
          outline-color var(--lens-highlight-duration) var(--lens-highlight-ease),
          box-shadow var(--lens-highlight-duration) var(--lens-highlight-ease) !important;
      }
      /* On-page heading tags — toggled from the Outline tab. Drawn in the
         shadow-root overlay layer, never inside the host page's flow. */
    `;
    document.head.appendChild(pageStyle);
  }

  // Mount Shadow DOM Host
  const host = document.createElement('div');
  host.id = HOST_ID;
  // Hidden until styles are applied so the panel never flashes unstyled
  host.style.visibility = 'hidden';
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  // Load the CSS as text and adopt it into the shadow root.
  //
  // Do NOT use <link href="chrome-extension://..."> or fetch() on a
  // chrome-extension:// URL from here: both are page-originated cross-scheme
  // requests, which Chrome can reject with "Unsafe attempt to load URL ...
  // Domains, protocols and ports must match" (reproduced on youtube.com).
  // Instead, the service worker reads the CSS from the extension origin and
  // hands us the text over messaging.
  function applyCssText(cssText) {
    if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in shadow) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(cssText);
      shadow.adoptedStyleSheets = [sheet];
    } else {
      const style = document.createElement('style');
      style.textContent = cssText;
      shadow.appendChild(style);
    }
  }

  function applyCssLinkFallback() {
    ['tokens.css', 'overlay.css'].forEach((file) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL(file);
      shadow.appendChild(link);
    });
  }

  function finishStyles() {
    host.style.visibility = '';
  }

  try {
    chrome.runtime.sendMessage({ type: 'LENS_GET_STYLES' }, (res) => {
      if (chrome.runtime.lastError || !res?.ok || !res.css) {
        // Fallback: read the files directly (works where the page allows it).
        Promise.all([
          fetch(chrome.runtime.getURL('tokens.css')).then((r) => r.text()),
          fetch(chrome.runtime.getURL('overlay.css')).then((r) => r.text())
        ])
          .then(([tokensCSS, overlayCSS]) => applyCssText(`${tokensCSS}\n${overlayCSS}`))
          .catch((err) => {
            console.warn('[Lens] Could not load overlay styles:', err);
            applyCssLinkFallback();
          })
          .finally(finishStyles);
        return;
      }
      applyCssText(res.css);
      finishStyles();
    });
  } catch (err) {
    // Extension context invalidated (e.g. extension reloaded mid-session)
    console.warn('[Lens] Could not request overlay styles:', err);
    applyCssLinkFallback();
    finishStyles();
  }

  const container = document.createElement('div');
  container.innerHTML = `
    <aside id="lens-root" role="dialog" aria-label="Lens SEO Inspector">
      <header class="lens-header" id="lens-drag-handle">
        <span class="lens-domain" id="lens-domain"></span>

        <div class="lens-header-actions">
          <span class="lens-pill lens-pill--ok" id="lens-index-pill">
            <span class="lens-pill-dot"></span>Indexable
          </span>
          <button class="lens-icon-btn" id="lens-copy-summary-btn" title="Copy Audit Summary (Markdown)" aria-label="Copy Audit Summary">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          </button>
          <button class="lens-rescan" id="lens-refresh-btn" title="Rescan page" aria-label="Rescan page">
            <span class="lens-rescan-badge">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="23 4 23 10 17 10"></polyline>
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
              </svg>
              <span>Rescan</span>
            </span>
          </button>
          <button class="lens-icon-btn" id="lens-close-btn" title="Close (Esc)" aria-label="Close Lens">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </header>

      <div class="lens-tabs-wrap">
        <nav class="lens-tabs" role="tablist" aria-label="Inspector views">
          <div class="lens-tab-indicator" id="lens-tab-indicator"></div>
          <button class="lens-tab is-active" role="tab" data-tab="overview">Overview</button>
          <button class="lens-tab" role="tab" data-tab="outline">Outline</button>
          <button class="lens-tab" role="tab" data-tab="social">Social</button>
          <button class="lens-tab" role="tab" data-tab="images">Images</button>
          <button class="lens-tab" role="tab" data-tab="links">Links</button>
        </nav>
      </div>

      <main class="lens-body" id="lens-body"></main>

      <footer class="lens-footer">
        <span>Drag header · Click items to locate</span>
        <span><span class="lens-badge lens-badge--key">1–5</span> <span class="lens-badge lens-badge--key">Esc</span></span>
      </footer>
    </aside>
  `;
  shadow.appendChild(container.firstElementChild);

  const root = shadow.getElementById('lens-root');
  const domainEl = shadow.getElementById('lens-domain');
  const indexPill = shadow.getElementById('lens-index-pill');
  const bodyEl = shadow.getElementById('lens-body');
  const indicator = shadow.getElementById('lens-tab-indicator');
  const tabs = Array.from(shadow.querySelectorAll('.lens-tab'));
  const copySummaryBtn = shadow.getElementById('lens-copy-summary-btn');
  const refreshBtn = shadow.getElementById('lens-refresh-btn');
  const closeBtn = shadow.getElementById('lens-close-btn');
  const dragHandle = shadow.getElementById('lens-drag-handle');

  const state = {
    activeTab: 'overview',
    imgFilter: 'all',
    linkFilter: 'all',
    highlightLinks: false,
    showHeadingTags: false,
    openSchemaIndex: null,
    techExpanded: new Set(),
    selectedVital: 'lcp',
    contrastExpanded: false,
    serpDevice: 'desktop',
    serpDraft: { title: null, desc: null },
    scanToken: 0,
    httpHeaders: { loading: true, xRobotsTag: '', status: null, unavailable: false },
    data: null
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const MAX_FLASH_TARGETS = 50;

  // Highlight several elements at once (e.g. every place a failing text style
  // appears) but only scroll to the first — many simultaneous smooth scrolls
  // would fight each other and land somewhere arbitrary.
  function flashElements(els) {
    const list = (els || []).filter((el) => el && el.isConnected);
    if (!list.length) return;
    const capped = list.slice(0, MAX_FLASH_TARGETS);

    capped.forEach((el) => el.classList.remove('lens-page-flash'));
    void capped[0].offsetWidth; // one reflow so re-adding restarts the flash
    capped.forEach((el) => el.classList.add('lens-page-flash'));

    capped[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      capped.forEach((el) => el.classList.remove('lens-page-flash'));
    }, 1500);
  }

  function flashElement(el) {
    flashElements([el]);
  }

  function meterClass(len, min, max) {
    if (len === 0 || len > max + 12) return 'lens-meter-fill--err';
    if (len < min || len > max) return 'lens-meter-fill--warn';
    return '';
  }

  // True SERP Pixel Measurement (Canvas 2D — Arial 20px title, Arial 14px description)
  const SERP_LIMITS = {
    desktop: { titleMax: 580, titleMin: 280, descMax: 920, descMin: 400 },
    mobile: { titleMax: 540, titleMin: 260, descMax: 680, descMin: 340 }
  };
  const SERP_TITLE_FONT = '400 20px Arial, sans-serif';
  const SERP_DESC_FONT = '400 14px Arial, sans-serif';
  const serpMeasureCtx = document.createElement('canvas').getContext('2d');

  function measureSerpPx(text, font) {
    if (!serpMeasureCtx) return (text || '').length * (font.includes('20px') ? 10 : 6);
    serpMeasureCtx.font = font;
    return Math.round(serpMeasureCtx.measureText(text || '').width);
  }

  function splitAtPixelLimit(text, maxPx, font) {
    const clean = (text || '').trim();
    const totalPx = measureSerpPx(clean, font);
    if (totalPx <= maxPx) {
      return { visible: clean, gap: '', cut: '', truncated: false, totalPx };
    }
    const ellipsisPx = measureSerpPx(' ...', font);
    const budget = Math.max(0, maxPx - ellipsisPx);
    let lo = 0;
    let hi = clean.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (measureSerpPx(clean.slice(0, mid), font) <= budget) lo = mid;
      else hi = mid - 1;
    }
    let cutIdx = lo;
    const lastSpace = clean.lastIndexOf(' ', lo);
    if (lastSpace > lo * 0.72) cutIdx = lastSpace;
    const rawCut = clean.slice(cutIdx);
    const gap = (rawCut.match(/^[ \t]+/) || [''])[0];
    return {
      visible: clean.slice(0, cutIdx).trimEnd(),
      gap,
      cut: rawCut.trimStart(),
      truncated: true,
      totalPx
    };
  }

  function serpMeterState(px, minPx, maxPx) {
    if (px === 0) return { cls: 'err', label: 'Missing' };
    if (px > maxPx) return { cls: 'err', label: `+${px - maxPx}px cut` };
    if (px < minPx) return { cls: 'warn', label: 'Short' };
    if (px > maxPx * 0.92) return { cls: 'warn', label: 'Tight fit' };
    return { cls: 'ok', label: 'Fits cleanly' };
  }

  function getActiveSerpValues(d) {
    return {
      title: state.serpDraft.title !== null ? state.serpDraft.title : d.title || '',
      desc: state.serpDraft.desc !== null ? state.serpDraft.desc : d.description || ''
    };
  }

  function buildSerpCutBannerHtml(tSplit, dSplit) {
    const cuts = [];
    if (tSplit.truncated) {
      cuts.push(`<strong>Title cut:</strong> <span class="serp-cut-strike">${escapeHtml(tSplit.cut)}</span>`);
    }
    if (dSplit.truncated) {
      cuts.push(`<strong>Desc cut:</strong> <span class="serp-cut-strike">${escapeHtml(dSplit.cut)}</span>`);
    }
    return cuts.join('<br/>');
  }

  // Rendered preview text: visible copy stays plain, the truncated tail is
  // marked in place with a red highlight.
  function buildSerpLineHtml(text, split, placeholder) {
    if (!(text || '').trim()) {
      return `<span class="serp-placeholder">${escapeHtml(placeholder)}</span>`;
    }
    if (!split.truncated) return escapeHtml(split.visible);
    return (
      escapeHtml(split.visible) +
      escapeHtml(split.gap || '') +
      `<span class="serp-cut-mark">${escapeHtml(split.cut)}</span>`
    );
  }

  function updateSerpCardInPlace() {
    if (!state.data || state.activeTab !== 'overview') return;
    const d = state.data;
    const lim = SERP_LIMITS[state.serpDevice] || SERP_LIMITS.desktop;
    const { title, desc } = getActiveSerpValues(d);
    const tSplit = splitAtPixelLimit(title, lim.titleMax, SERP_TITLE_FONT);
    const dSplit = splitAtPixelLimit(desc, lim.descMax, SERP_DESC_FONT);
    const isDirty = title !== (d.title || '') || desc !== (d.description || '');

    const card = shadow.getElementById('lens-serp-card');
    if (!card) return;
    card.classList.toggle('is-dirty', isDirty);

    const draftTag = shadow.getElementById('lens-serp-draft-tag');
    if (draftTag) draftTag.hidden = !isDirty;

    const actions = shadow.getElementById('lens-serp-actions');
    if (actions) actions.hidden = !isDirty;

    const hint = shadow.getElementById('lens-serp-hint');
    if (hint) hint.hidden = isDirty;

    const cutBanner = shadow.getElementById('lens-serp-cut-banner');
    if (cutBanner) {
      const cutHtml = buildSerpCutBannerHtml(tSplit, dSplit);
      cutBanner.hidden = !cutHtml;
      cutBanner.innerHTML = cutHtml;
    }

    const titleView = shadow.getElementById('lens-serp-title-view');
    if (titleView) {
      titleView.innerHTML = buildSerpLineHtml(title, tSplit, 'Untitled page');
    }
    const descView = shadow.getElementById('lens-serp-desc-view');
    if (descView) {
      descView.innerHTML = buildSerpLineHtml(desc, dSplit, 'No meta description found on this page.');
    }

    const applyMeter = (kind, split, maxPx, minPx, len) => {
      const st = serpMeterState(split.totalPx, minPx, maxPx);
      const pct = Math.min(100, Math.round((split.totalPx / maxPx) * 100));
      const pxEl = shadow.getElementById(`lens-serp-${kind}-px`);
      const barEl = shadow.getElementById(`lens-serp-${kind}-bar`);
      const charsEl = shadow.getElementById(`lens-serp-${kind}-chars`);
      const statusEl = shadow.getElementById(`lens-serp-${kind}-status`);

      if (pxEl) {
        pxEl.textContent = `${split.totalPx} / ${maxPx}px`;
        pxEl.className = `lens-meter-val ${
          st.cls === 'err' ? 'lens-meter-val--err' : st.cls === 'warn' ? 'lens-meter-val--warn' : ''
        }`;
      }
      if (barEl) {
        barEl.style.width = `${pct}%`;
        barEl.className = `lens-meter-fill ${
          st.cls === 'err' ? 'lens-meter-fill--err' : st.cls === 'warn' ? 'lens-meter-fill--warn' : ''
        }`;
      }
      if (charsEl) charsEl.textContent = `${len} chars`;
      if (statusEl) statusEl.textContent = st.label;
    };

    applyMeter('title', tSplit, lim.titleMax, lim.titleMin, title.length);
    applyMeter('desc', dSplit, lim.descMax, lim.descMin, desc.length);
  }

  function bindSerpEvents() {
    if (!state.data) return;
    const titleEl = shadow.getElementById('lens-serp-title-input');
    const descEl = shadow.getElementById('lens-serp-desc-input');
    if (!titleEl || !descEl) return;

    // The preview renders rich text so the truncated tail can carry an inline
    // marker. Editing swaps to the plain textarea and back on blur.
    const bindSerpEditable = (wrapperId) => {
      const wrapper = shadow.getElementById(wrapperId);
      if (!wrapper) return;
      const view = wrapper.querySelector('.serp-line-view');
      const input = wrapper.querySelector('textarea');
      if (!view || !input) return;

      const enterEdit = () => {
        if (wrapper.classList.contains('is-editing')) return;
        wrapper.classList.add('is-editing');
        input.focus();
        const end = input.value.length;
        try {
          input.setSelectionRange(end, end);
        } catch (err) {
          /* selection is best-effort */
        }
      };

      wrapper.addEventListener('click', (e) => {
        if (wrapper.classList.contains('is-editing')) return;
        e.preventDefault();
        enterEdit();
      });

      view.addEventListener('focus', enterEdit);

      input.addEventListener('blur', () => wrapper.classList.remove('is-editing'));
    };

    bindSerpEditable('lens-serp-title-editable');
    bindSerpEditable('lens-serp-desc-editable');

    titleEl.addEventListener('input', () => {
      const cleaned = titleEl.value.replace(/\n/g, ' ');
      if (titleEl.value !== cleaned) titleEl.value = cleaned;
      state.serpDraft.title = cleaned;
      updateSerpCardInPlace();
    });

    descEl.addEventListener('input', () => {
      const cleaned = descEl.value.replace(/\n/g, ' ');
      if (descEl.value !== cleaned) descEl.value = cleaned;
      state.serpDraft.desc = cleaned;
      updateSerpCardInPlace();
    });

    shadow.querySelectorAll('[data-serp-device]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.serpDevice = btn.dataset.serpDevice === 'mobile' ? 'mobile' : 'desktop';
        shadow.querySelectorAll('[data-serp-device]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.serpDevice === state.serpDevice);
        });
        updateSerpCardInPlace();
      });
    });

    const resetBtn = shadow.getElementById('lens-serp-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.serpDraft = { title: null, desc: null };
        titleEl.value = state.data.title || '';
        descEl.value = state.data.description || '';
        updateSerpCardInPlace();
      });
    }

    const flashCopied = (btn, label) => {
      const orig = btn.textContent;
      btn.textContent = label;
      setTimeout(() => {
        if (btn.isConnected) btn.textContent = orig;
      }, 1300);
    };

    const copyTextBtn = shadow.getElementById('lens-serp-copy-text');
    if (copyTextBtn) {
      copyTextBtn.addEventListener('click', () => {
        const { title, desc } = getActiveSerpValues(state.data);
        const payload = `Title: ${title.trim()}\nDescription: ${desc.trim()}`;
        navigator.clipboard?.writeText(payload).catch(() => {});
        flashCopied(copyTextBtn, 'Copied');
      });
    }

    const copyHtmlBtn = shadow.getElementById('lens-serp-copy-html');
    if (copyHtmlBtn) {
      copyHtmlBtn.addEventListener('click', () => {
        const { title, desc } = getActiveSerpValues(state.data);
        const safeDesc = desc.trim().replace(/"/g, '&quot;');
        const payload = `<title>${title.trim()}</title>\n<meta name="description" content="${safeDesc}" />`;
        navigator.clipboard?.writeText(payload).catch(() => {});
        flashCopied(copyHtmlBtn, 'Copied');
      });
    }
  }

  function downloadCsv(filename, headers, rows) {
    const csvEscape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) => r.map(csvEscape).join(','))
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function isHeaderNoindex() {
    return /noindex/i.test(state.httpHeaders?.xRobotsTag || '');
  }

  function formatXRobotsValue(h) {
    if (!h || h.loading) return 'Checking…';
    if (h.unavailable) return 'Unavailable';
    return h.xRobotsTag || 'None';
  }

  function renderHeader(d) {
    domainEl.textContent = d.domain || 'local';
    if (d.isNoindex || isHeaderNoindex()) {
      indexPill.className = 'lens-pill lens-pill--err';
      indexPill.innerHTML = '<span class="lens-pill-dot"></span>Noindex';
    } else if (d.canonicalStatus === 'other') {
      indexPill.className = 'lens-pill lens-pill--warn';
      indexPill.innerHTML = '<span class="lens-pill-dot"></span>Canonicalized';
    } else {
      indexPill.className = 'lens-pill lens-pill--ok';
      indexPill.innerHTML = '<span class="lens-pill-dot"></span>Indexable';
    }
  }

  // Compute the contrast audit on first use (Overview render or summary copy)
  // and cache it on the page data object for this scan.
  function ensureContrast(d) {
    if (!d) return null;
    if (!d.contrast && typeof window.__LENS_CONTRAST__ === 'function') {
      try {
        d.contrast = window.__LENS_CONTRAST__();
      } catch {
        d.contrast = {
          checked: 0,
          failing: 0,
          skipped: 0,
          groups: [],
          passRate: 1,
          truncated: false,
          error: true
        };
      }
    }
    return d.contrast;
  }

  function renderReadabilityCard(r) {
    if (!r || r.tooShort) {
      return `
        <div class="lens-readability">
          <div class="lens-gauge-wrap" aria-label="Readability unavailable">
            <svg class="lens-gauge-svg" viewBox="0 0 76 44">
              <path class="lens-gauge-track" d="M 8 39 A 30 30 0 0 1 68 39" />
            </svg>
            <span class="lens-gauge-val">—</span>
          </div>
          <div class="lens-readability-copy">
            <div class="lens-readability-top">
              <span class="lens-readability-title">Readability</span>
              <span class="lens-badge lens-badge--uppercase">Too short</span>
            </div>
            <p class="lens-readability-desc">Needs at least 30 words of body copy to score.</p>
          </div>
        </div>
      `;
    }

    const arcLen = Math.PI * 30;
    const offset = (arcLen * (1 - r.pct)).toFixed(2);
    const fillToneClass =
      r.tone === 'warn' ? 'lens-gauge-fill--warn' : r.tone === 'err' ? 'lens-gauge-fill--err' : '';
    const pillToneClass =
      r.tone === 'warn' ? 'lens-pill--warn' : r.tone === 'err' ? 'lens-pill--err' : 'lens-pill--ok';

    return `
      <div class="lens-readability">
        <div class="lens-gauge-wrap" aria-label="Readability Grade ${r.grade}">
          <svg class="lens-gauge-svg" viewBox="0 0 76 44">
            <path class="lens-gauge-track" d="M 8 39 A 30 30 0 0 1 68 39" />
            <path
              class="lens-gauge-fill ${fillToneClass}"
              d="M 8 39 A 30 30 0 0 1 68 39"
              stroke-dasharray="${arcLen.toFixed(2)}"
              stroke-dashoffset="${offset}"
            />
          </svg>
          <span class="lens-gauge-val">G${r.grade}</span>
        </div>
        <div class="lens-readability-copy">
          <div class="lens-readability-top">
            <span class="lens-readability-title">${escapeHtml(r.label)}</span>
            <span class="lens-pill ${pillToneClass}">${escapeHtml(r.pill)}</span>
          </div>
          <p class="lens-readability-desc">${escapeHtml(r.desc)}</p>
          <div class="lens-readability-meta">
            <span>Ease ${r.ease}/100</span>
            <span>·</span>
            <span>${r.wps} words / sentence</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderContrastCard(c) {
    if (!c || c.error) {
      return `
        <div class="lens-contrast">
          <div class="lens-contrast-head">
            <span class="lens-contrast-title">Contrast</span>
            <span class="lens-pill lens-pill--idle"><span class="lens-pill-dot"></span>Unavailable</span>
          </div>
          <p class="lens-contrast-desc">Could not scan text contrast on this page.</p>
        </div>
      `;
    }

    if (!c.checked) {
      return `
        <div class="lens-contrast">
          <div class="lens-contrast-head">
            <span class="lens-contrast-title">Contrast</span>
            <span class="lens-pill lens-pill--idle"><span class="lens-pill-dot"></span>No text</span>
          </div>
          <p class="lens-contrast-desc">No readable text found on this page.</p>
        </div>
      `;
    }

    const passPct = Math.round(c.passRate * 100);
    const groupCount = c.groups.length;
    const tone = groupCount === 0 ? 'ok' : groupCount <= 2 ? 'warn' : 'err';
    const pillClass = `lens-pill--${tone}`;
    const pillLabel =
      groupCount === 0
        ? 'All pass'
        : `${groupCount} style${groupCount === 1 ? '' : 's'} below AA`;
    const shown = state.contrastExpanded ? c.groups : c.groups.slice(0, 3);

    const summary =
      groupCount === 0
        ? `All ${c.checked} sampled text elements meet WCAG AA.`
        : `${c.failing} of ${c.checked} text elements fall below AA (${passPct}% pass).`;

    const rows = shown
      .map((group) => {
        const idx = c.groups.indexOf(group);
        return `
          <button
            class="lens-contrast-row"
            type="button"
            data-contrast-idx="${idx}"
            title="Click to highlight ${group.count} place${group.count === 1 ? '' : 's'} — e.g. ${escapeHtml(group.sample)}"
          >
            <span
              class="lens-contrast-swatch"
              style="background:${group.bg};color:${group.fg}"
              aria-hidden="true"
            >Aa</span>
            <span class="lens-contrast-info">
              <span class="lens-contrast-line">
                <span class="lens-contrast-ratio">${group.ratio.toFixed(1)}:1</span>
                <span class="lens-contrast-req">needs ${group.required}:1</span>
              </span>
              <span class="lens-contrast-sub">${group.fg.toUpperCase()} on ${group.bg.toUpperCase()} · ${group.fontSize}px · ${group.count} place${group.count === 1 ? '' : 's'}</span>
            </span>
            <svg class="lens-contrast-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        `;
      })
      .join('');

    const moreBtn =
      groupCount > 3
        ? `<button class="lens-btn lens-btn--quiet lens-btn--block lens-btn--spaced lens-btn--roomy" type="button" data-contrast-more>
             ${state.contrastExpanded ? 'Show less' : `View all ${groupCount} styles`}
           </button>`
        : '';

    const notes = [];
    if (c.skipped) {
      notes.push(
        `${c.skipped} text node${c.skipped === 1 ? '' : 's'} skipped — image or gradient background.`
      );
    }
    if (c.truncated) {
      notes.push(`Audit capped at ${c.cap || 1500} text nodes.`);
    }
    const noteHtml = notes.length
      ? `<p class="lens-contrast-skipped">${escapeHtml(notes.join(' '))}</p>`
      : '';

    return `
      <div class="lens-contrast">
        <div class="lens-contrast-head">
          <span class="lens-contrast-title">Contrast</span>
          <span class="lens-pill ${pillClass}">
            <span class="lens-pill-dot"></span>${pillLabel}
          </span>
        </div>
        <div class="lens-contrast-bar">
          <span class="lens-contrast-seg lens-contrast-seg--ok" style="width:${passPct}%"></span>
          ${groupCount ? `<span class="lens-contrast-seg lens-contrast-seg--${tone}" style="width:${100 - passPct}%"></span>` : ''}
        </div>
        <p class="lens-contrast-desc">${escapeHtml(summary)}</p>
        <div class="lens-contrast-list">
          ${rows || '<div class="lens-contrast-empty">No low-contrast text found on this page.</div>'}
        </div>
        ${moreBtn}
        ${noteHtml}
      </div>
    `;
  }

  function renderVitalsInner(v) {
    if (!v || !v.metrics) return '';
    const m = v.metrics;
    const activeDetail = state.selectedVital ? m[state.selectedVital] : null;
    const pillTone =
      v.overallTone === 'ok'
        ? 'lens-pill--ok'
        : v.overallTone === 'warn'
        ? 'lens-pill--warn'
        : v.overallTone === 'err'
        ? 'lens-pill--err'
        : 'lens-pill--idle';

    const tiles = ['lcp', 'cls', 'inp']
      .map((key) => {
        const item = m[key];
        const isSel = state.selectedVital === key;
        return `
          <button
            class="lens-vital ${isSel ? 'is-selected' : ''}"
            type="button"
            data-vital-key="${key}"
            title="Click to inspect ${item.label} threshold"
            aria-expanded="${isSel ? 'true' : 'false'}"
          >
            <div class="lens-vital-head">
              <span class="lens-vital-name">${item.label}</span>
              <span class="lens-vital-dot lens-vital-dot--${item.tone}"></span>
            </div>
            <div class="lens-vital-val">${escapeHtml(item.val)}</div>
            <div class="lens-vital-sub">${escapeHtml(item.sub)}</div>
          </button>
        `;
      })
      .join('');

    const detailHtml = activeDetail
      ? `<span><strong>${activeDetail.label}:</strong> ${escapeHtml(activeDetail.detail)}</span>
         <span class="lens-vital-target">${escapeHtml(activeDetail.target)}</span>`
      : '';

    return `
      <div class="lens-section-head">
        <span class="lens-section-label">Core Web Vitals</span>
        <span class="lens-pill ${pillTone}">
          <span class="lens-pill-dot"></span>${escapeHtml(v.overallLabel)}
        </span>
      </div>
      <div class="lens-vitals">${tiles}</div>
      <div class="lens-vital-detail-shell${activeDetail ? '' : ' is-collapsed'}" id="lens-vital-detail-shell" aria-hidden="${activeDetail ? 'false' : 'true'}">
        <div class="lens-vital-detail-clip">
          <div class="lens-vital-detail" id="lens-vital-detail" role="status">${detailHtml}</div>
        </div>
      </div>
    `;
  }

  function renderVitalsSection(v) {
    if (!v || !v.metrics) return '';
    return `
      <section class="lens-panel-enter" id="lens-vitals-section">
        ${renderVitalsInner(v)}
      </section>
    `;
  }

  function refreshVitalsSectionInPlace() {
    if (state.activeTab !== 'overview' || !state.data?.vitals) return;
    const sec = shadow.getElementById('lens-vitals-section');
    if (!sec) return;
    sec.innerHTML = renderVitalsInner(state.data.vitals);
    bindVitalEvents(sec);
  }

  function updateVitalSelectionInPlace(containerEl) {
    const metrics = state.data?.vitals?.metrics;
    if (!metrics) return;
    const activeDetail = state.selectedVital ? metrics[state.selectedVital] : null;

    containerEl.querySelectorAll('[data-vital-key]').forEach((btn) => {
      const isSelected = btn.dataset.vitalKey === state.selectedVital;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-expanded', isSelected ? 'true' : 'false');
    });

    const shell = containerEl.querySelector('#lens-vital-detail-shell');
    const detail = containerEl.querySelector('#lens-vital-detail');
    if (!shell || !detail) return;

    if (activeDetail) {
      detail.innerHTML = `
        <span><strong>${activeDetail.label}:</strong> ${escapeHtml(activeDetail.detail)}</span>
        <span class="lens-vital-target">${escapeHtml(activeDetail.target)}</span>
      `;
      shell.classList.remove('is-collapsed');
      shell.setAttribute('aria-hidden', 'false');
    } else {
      shell.classList.add('is-collapsed');
      shell.setAttribute('aria-hidden', 'true');
    }
  }

  function bindVitalEvents(containerEl) {
    containerEl.querySelectorAll('[data-vital-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.vitalKey;
        state.selectedVital = state.selectedVital === key ? null : key;
        updateVitalSelectionInPlace(containerEl);
      });
    });
  }

  function bindContrastEvents(containerEl) {
    containerEl.querySelectorAll('[data-contrast-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const group = state.data?.contrast?.groups?.[Number(row.dataset.contrastIdx)];
        if (group) flashElements(group.els || [group.el]);
      });
    });

    const moreBtn = containerEl.querySelector('[data-contrast-more]');
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        state.contrastExpanded = !state.contrastExpanded;
        render();
      });
    }
  }

  function buildAuditSummaryMarkdown(d) {
    const missingAltCount = d.images.filter((i) => i.missingAlt).length;
    const h1Count = d.headings.filter((h) => h.level === 1).length;
    const skippedCount = d.headings.filter((h) => h.skipped).length;
    const externalCount = d.links.filter((l) => l.external).length;
    const internalCount = d.links.length - externalCount;
    const nofollowCount = d.links.filter((l) => l.nofollow).length;
    const weakAnchorCount = d.links.filter((l) => l.weakAnchor).length;

    const indexStatus =
      d.isNoindex || isHeaderNoindex()
        ? 'Noindex'
        : d.canonicalStatus === 'other'
        ? 'Canonicalized (points to another URL)'
        : 'Indexable';

    const titleStatus =
      d.title.length === 0
        ? 'Missing'
        : d.title.length < 30
        ? 'Short'
        : d.title.length > 60
        ? 'Long'
        : 'Good';
    const descStatus =
      d.description.length === 0
        ? 'Missing'
        : d.description.length < 70
        ? 'Short'
        : d.description.length > 155
        ? 'Long'
        : 'Good';

    const r = d.readability;
    const readabilityLine =
      r && !r.tooShort
        ? `Grade ${r.grade} (${r.label} · Ease ${r.ease}/100 · ${r.wps} words/sentence)`
        : 'Too short to score (< 30 words)';

    const c = ensureContrast(d);
    const contrastLine =
      !c || !c.checked
        ? 'Unavailable'
        : c.groups.length
        ? `${Math.round(c.passRate * 100)}% pass · ${c.groups.length} style${c.groups.length === 1 ? '' : 's'} below AA`
        : `All ${c.checked} sampled text elements pass AA`;

    const v = d.vitals;
    const vitalsLine =
      v && v.metrics
        ? `LCP ${v.metrics.lcp.val} · CLS ${v.metrics.cls.val} · INP ${v.metrics.inp.val} (${v.overallLabel})`
        : 'Unavailable';

    const canonicalText =
      d.canonicalStatus === 'self'
        ? `Self (${d.canonical})`
        : d.canonicalStatus === 'other'
        ? `Different URL (${d.canonical})`
        : 'Missing';

    const schemaTypes = d.schemas.length
      ? d.schemas.map((s) => s.type).join(', ')
      : 'None detected';

    const flags = [];
    if (d.isNoindex || isHeaderNoindex()) flags.push('Page is set to `noindex`');
    if (d.canonicalStatus === 'missing') flags.push('Missing canonical tag');
    if (d.canonicalStatus === 'other') flags.push('Canonical points to a different URL');
    if (d.title.length === 0) flags.push('Missing `<title>`');
    else if (d.title.length > 60) flags.push(`Title is long (${d.title.length} chars)`);
    if (d.description.length === 0) flags.push('Missing meta description');
    else if (d.description.length > 155) flags.push(`Meta description is long (${d.description.length} chars)`);
    if (h1Count === 0) flags.push('No H1 heading found');
    else if (h1Count > 1) flags.push(`Multiple H1 headings (${h1Count})`);
    if (skippedCount > 0) flags.push(`Skipped heading levels (${skippedCount})`);
    if (missingAltCount > 0) flags.push(`${missingAltCount} image${missingAltCount > 1 ? 's' : ''} missing alt text`);
    if (!d.og.image) flags.push('Missing `og:image`');
    if (weakAnchorCount > 0) flags.push(`${weakAnchorCount} vague link anchor${weakAnchorCount > 1 ? 's' : ''}`);
    if (c?.groups?.length) {
      flags.push(
        `${c.groups.length} low-contrast text style${c.groups.length === 1 ? '' : 's'}`
      );
    }
    if (v?.metrics?.lcp?.tone === 'warn' || v?.metrics?.lcp?.tone === 'err') {
      flags.push(`Slow LCP (${v.metrics.lcp.val})`);
    }
    if (v?.metrics?.cls?.tone === 'warn' || v?.metrics?.cls?.tone === 'err') {
      flags.push(`Layout shift detected (CLS ${v.metrics.cls.val})`);
    }
    if (v?.metrics?.inp?.tone === 'warn' || v?.metrics?.inp?.tone === 'err') {
      flags.push(`Sluggish INP (${v.metrics.inp.val})`);
    }

    const lines = [
      `## SEO Audit — ${d.domain}`,
      `- **URL:** ${d.url}`,
      `- **Status:** ${indexStatus}`,
      '',
      '### Metadata',
      `- **Title (${d.title.length}/60 · ${titleStatus}):** ${d.title || 'Not set'}`,
      `- **Description (${d.description.length}/155 · ${descStatus}):** ${d.description || 'Not set'}`,
      `- **Canonical:** ${canonicalText}`,
      `- **Robots:** ${d.robots}`,
      `- **X-Robots-Tag:** ${formatXRobotsValue(state.httpHeaders)}`,
      `- **Structured Data:** ${schemaTypes}`,
      '',
      '### Content & Performance',
      `- **Words:** ${d.words.toLocaleString()} (${d.readMins} min read)`,
      `- **Readability:** ${readabilityLine}`,
      `- **Contrast:** ${contrastLine}`,
      `- **Core Web Vitals:** ${vitalsLine}`,
      `- **Headings:** ${d.headings.length} total (${h1Count} H1${skippedCount ? `, ${skippedCount} skipped` : ''})`,
      `- **Images:** ${d.images.length} total (${missingAltCount} missing alt)`,
      `- **Links:** ${d.links.length} total (${internalCount} internal, ${externalCount} external, ${nofollowCount} nofollow)`,
      `- **Open Graph:** ${d.og.image ? 'og:image set' : 'og:image missing'}${d.og.twitterCard ? ` · ${d.og.twitterCard}` : ''}`,
      `- **Tech Stack:** ${d.tech && d.tech.total ? (d.tech.groups || []).flatMap((g) => g.items.map((i) => (i.version ? `${i.name} ${i.version}` : i.name))).join(', ') : 'None detected'}`,
      '',
      '### Flags',
      ...(flags.length ? flags.map((f) => `- ${f}`) : ['- No major on-page issues detected'])
    ];

    return lines.join('\n');
  }

  function monogramFor(name) {
    const words = String(name)
      .split(/\s+/)
      .map((word) => word.replace(/[^A-Za-z0-9]/g, ''))
      .filter(Boolean);
    if (words.length >= 2) {
      return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }
    return (words[0] || '?').charAt(0).toUpperCase();
  }

  function renderTechChip(item) {
    const monogram = monogramFor(item.name);
    const isPossible = item.confidence === 'possible';
    const title = [item.evidence, isPossible ? 'Lower confidence' : '']
      .filter(Boolean)
      .join(' · ');
    return `
      <span class="tech-chip${isPossible ? ' is-possible' : ''}" title="${escapeHtml(title)}">
        <span class="tech-mono" aria-hidden="true">${escapeHtml(monogram)}</span>
        <span class="tech-name">${escapeHtml(item.name)}</span>
        ${item.version ? `<span class="tech-ver">${escapeHtml(item.version)}</span>` : ''}
      </span>
    `;
  }

  const TECH_CAP = 2;

  function renderTechGroup(group) {
    const expanded = state.techExpanded.has(group.key);
    const items = group.items;
    const shown = expanded ? items : items.slice(0, TECH_CAP);
    const hidden = items.length - shown.length;
    const chips = shown.map(renderTechChip).join('');

    let moreBtn = '';
    if (!expanded && hidden > 0) {
      moreBtn = `<button type="button" class="tech-more" data-tech-group="${escapeHtml(group.key)}">+${hidden} more</button>`;
    } else if (expanded && items.length > TECH_CAP) {
      moreBtn = `<button type="button" class="tech-more" data-tech-group="${escapeHtml(group.key)}">Show less</button>`;
    }

    const themeItem = group.key === 'cms' ? items.find((item) => item.theme) : null;
    const themeLine = themeItem
      ? `<div class="tech-theme-line">Theme · <strong>${escapeHtml(themeItem.theme.name)}</strong>${themeItem.theme.version ? ` ${escapeHtml(themeItem.theme.version)}` : ''}</div>`
      : '';

    return `
      <div class="tech-group">
        <div class="tech-group-label">${escapeHtml(group.label)}</div>
        <div class="tech-grid">${chips}${moreBtn}</div>
        ${themeLine}
      </div>
    `;
  }

  function renderTechInner(d) {
    const tech = d.tech || { total: 0, groups: [] };
    const groups = tech.groups || [];
    const body = groups.length
      ? groups.map(renderTechGroup).join('')
      : '<div class="lens-empty">No common technologies detected on this page.</div>';

    return `
      <div class="lens-section-head">
        <span class="lens-section-label">Tech Stack (${tech.total || 0})</span>
        ${tech.total ? `
          <button class="lens-btn" id="lens-export-tech">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            <span>Export CSV</span>
          </button>
        ` : ''}
      </div>
      <div class="lens-card">${body}</div>
    `;
  }

  function renderTechSection(d) {
    return `<section class="lens-panel-enter" id="lens-tech-section">${renderTechInner(d)}</section>`;
  }

  function refreshTechInPlace() {
    if (state.activeTab !== 'overview' || !state.data) return;
    const section = shadow.getElementById('lens-tech-section');
    if (!section) return;
    section.innerHTML = renderTechInner(state.data);
    bindTechEvents(section);
  }

  function bindTechEvents(containerEl) {
    containerEl.querySelectorAll('[data-tech-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.techGroup;
        if (state.techExpanded.has(key)) state.techExpanded.delete(key);
        else state.techExpanded.add(key);
        refreshTechInPlace();
      });
    });

    const exportBtn = containerEl.querySelector('#lens-export-tech');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const tech = state.data?.tech;
        if (!tech || !tech.groups) return;
        const rows = [];
        tech.groups.forEach((group) => {
          group.items.forEach((item) => {
            rows.push([
              group.label,
              item.name,
              item.version || '',
              item.confidence === 'possible' ? 'Possible' : 'High',
              item.evidence || ''
            ]);
          });
        });
        downloadCsv(
          `${state.data.domain}-stack.csv`,
          ['Category', 'Technology', 'Version', 'Confidence', 'Evidence'],
          rows
        );
      });
    }
  }

  function renderOverview(d) {
    const lim = SERP_LIMITS[state.serpDevice] || SERP_LIMITS.desktop;
    const { title: activeTitle, desc: activeDesc } = getActiveSerpValues(d);
    const tSplit = splitAtPixelLimit(activeTitle, lim.titleMax, SERP_TITLE_FONT);
    const dSplit = splitAtPixelLimit(activeDesc, lim.descMax, SERP_DESC_FONT);
    const tSt = serpMeterState(tSplit.totalPx, lim.titleMin, lim.titleMax);
    const dSt = serpMeterState(dSplit.totalPx, lim.descMin, lim.descMax);
    const titlePct = Math.min(100, Math.round((tSplit.totalPx / lim.titleMax) * 100));
    const descPct = Math.min(100, Math.round((dSplit.totalPx / lim.descMax) * 100));
    const isDirty = activeTitle !== (d.title || '') || activeDesc !== (d.description || '');
    const cutHtml = buildSerpCutBannerHtml(tSplit, dSplit);
    const missingAltCount = d.images.filter((i) => i.missingAlt).length;
    const contrast = ensureContrast(d);

    const canonicalBadge =
      d.canonicalStatus === 'self'
        ? '<span class="lens-badge lens-badge--uppercase lens-badge--ok">Self</span>'
        : d.canonicalStatus === 'other'
        ? '<span class="lens-badge lens-badge--uppercase lens-badge--warn">Different URL</span>'
        : '<span class="lens-badge lens-badge--uppercase lens-badge--err">Missing</span>';

    const schemaChips = d.schemas
      .map(
        (s, idx) => `
        <button class="lens-btn lens-btn--quiet ${state.openSchemaIndex === idx ? 'is-active' : ''}" data-schema-idx="${idx}">
          ${escapeHtml(s.type)}
        </button>
      `
      )
      .join('');

    const schemaViewer =
      state.openSchemaIndex !== null && d.schemas[state.openSchemaIndex]
        ? `<pre class="lens-json-box">${escapeHtml(d.schemas[state.openSchemaIndex].json)}</pre>`
        : '';

    return `
      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Google SERP Preview</span>
          <div class="lens-device-seg" role="group" aria-label="SERP viewport">
            <button
              type="button"
              class="lens-device-btn ${state.serpDevice === 'desktop' ? 'is-active' : ''}"
              data-serp-device="desktop"
              title="Desktop SERP limits (580px / 920px)"
              aria-label="Desktop SERP limits"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
            </button>
            <button
              type="button"
              class="lens-device-btn ${state.serpDevice === 'mobile' ? 'is-active' : ''}"
              data-serp-device="mobile"
              title="Mobile SERP limits (540px / 680px)"
              aria-label="Mobile SERP limits"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
            </button>
          </div>
        </div>
        <div class="lens-card ${isDirty ? 'is-dirty' : ''}" id="lens-serp-card">
          <div class="serp-site">
            <img class="serp-favicon" src="${escapeHtml(d.favicon)}" alt="" />
            <span class="serp-url">${escapeHtml(d.displayUrl)}</span>
            <span class="lens-badge lens-badge--warn serp-draft-tag" id="lens-serp-draft-tag" ${isDirty ? '' : 'hidden'}>Draft</span>
          </div>
          <div class="serp-editable" id="lens-serp-title-editable" title="Click to draft a title rewrite">
            <div
              class="serp-line-view serp-inline-input--title"
              id="lens-serp-title-view"
              role="textbox"
              tabindex="0"
              aria-label="Draft page title"
            >${buildSerpLineHtml(activeTitle, tSplit, 'Untitled page')}</div>
            <textarea
              id="lens-serp-title-input"
              class="serp-inline-input serp-inline-input--title"
              rows="1"
              placeholder="Untitled page"
              spellcheck="true"
            >${escapeHtml(activeTitle)}</textarea>
          </div>
          <div class="serp-editable" id="lens-serp-desc-editable" title="Click to draft a meta description rewrite">
            <div
              class="serp-line-view serp-inline-input--desc"
              id="lens-serp-desc-view"
              role="textbox"
              tabindex="0"
              aria-label="Draft meta description"
            >${buildSerpLineHtml(activeDesc, dSplit, 'No meta description found on this page.')}</div>
            <textarea
              id="lens-serp-desc-input"
              class="serp-inline-input serp-inline-input--desc"
              rows="2"
              placeholder="No meta description found on this page."
              spellcheck="true"
            >${escapeHtml(activeDesc)}</textarea>
          </div>
          <div class="serp-cut-preview" id="lens-serp-cut-banner" ${cutHtml ? '' : 'hidden'}>${cutHtml}</div>
          <div class="lens-meters">
            <div>
              <div class="lens-meter-row">
                <span class="lens-meter-label">Title</span>
                <span class="lens-meter-val ${tSt.cls === 'err' ? 'lens-meter-val--err' : tSt.cls === 'warn' ? 'lens-meter-val--warn' : ''}" id="lens-serp-title-px">${tSplit.totalPx} / ${lim.titleMax}px</span>
              </div>
              <div class="lens-meter-track">
                <div class="lens-meter-fill ${tSt.cls === 'err' ? 'lens-meter-fill--err' : tSt.cls === 'warn' ? 'lens-meter-fill--warn' : ''}" id="lens-serp-title-bar" style="width:${titlePct}%"></div>
              </div>
              <div class="lens-meter-sub">
                <span id="lens-serp-title-chars">${activeTitle.length} chars</span>
                <span id="lens-serp-title-status">${escapeHtml(tSt.label)}</span>
              </div>
            </div>
            <div>
              <div class="lens-meter-row">
                <span class="lens-meter-label">Description</span>
                <span class="lens-meter-val ${dSt.cls === 'err' ? 'lens-meter-val--err' : dSt.cls === 'warn' ? 'lens-meter-val--warn' : ''}" id="lens-serp-desc-px">${dSplit.totalPx} / ${lim.descMax}px</span>
              </div>
              <div class="lens-meter-track">
                <div class="lens-meter-fill ${dSt.cls === 'err' ? 'lens-meter-fill--err' : dSt.cls === 'warn' ? 'lens-meter-fill--warn' : ''}" id="lens-serp-desc-bar" style="width:${descPct}%"></div>
              </div>
              <div class="lens-meter-sub">
                <span id="lens-serp-desc-chars">${activeDesc.length} chars</span>
                <span id="lens-serp-desc-status">${escapeHtml(dSt.label)}</span>
              </div>
            </div>
          </div>
          <div class="serp-actions" id="lens-serp-actions" ${isDirty ? '' : 'hidden'}>
            <button type="button" class="lens-btn lens-btn--quiet lens-btn--compact" id="lens-serp-reset">Reset</button>
            <div class="serp-actions-group">
              <button type="button" class="lens-btn lens-btn--quiet lens-btn--compact" id="lens-serp-copy-text">Copy text</button>
              <button type="button" class="lens-btn lens-btn--compact lens-btn--primary" id="lens-serp-copy-html">Copy &lt;meta&gt;</button>
            </div>
          </div>
          <div class="serp-hint-row" id="lens-serp-hint" ${isDirty ? 'hidden' : ''}>
            <span>Click title or description to draft a rewrite</span>
            <span>Arial 20px / 14px</span>
          </div>
        </div>
      </section>

      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Content &amp; Readability</span>
        </div>
        <div class="lens-stats">
          <div class="lens-stat">
            <div class="lens-stat-val">${d.words.toLocaleString()}</div>
            <div class="lens-stat-label">Words</div>
          </div>
          <div class="lens-stat">
            <div class="lens-stat-val">${d.readMins} min</div>
            <div class="lens-stat-label">Read time</div>
          </div>
          <div class="lens-stat">
            <div class="lens-stat-val">${missingAltCount}</div>
            <div class="lens-stat-label">Missing alt</div>
          </div>
        </div>
        ${renderReadabilityCard(d.readability)}
        ${renderContrastCard(contrast)}
      </section>

      ${renderVitalsSection(d.vitals)}

      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Index &amp; Technical</span>
          <div class="lens-btn-row">
            <a class="lens-btn lens-btn--quiet" href="${escapeHtml(d.origin)}/robots.txt" target="_blank" rel="noopener">robots.txt</a>
            <a class="lens-btn lens-btn--quiet" href="${escapeHtml(d.origin)}/sitemap.xml" target="_blank" rel="noopener">sitemap.xml</a>
          </div>
        </div>
        <div class="lens-card">
          <div class="lens-kv-list">
            <div class="lens-kv-row">
              <span class="lens-kv-key">Canonical ${canonicalBadge}</span>
              <span class="lens-kv-val">${escapeHtml(d.canonical || 'Not set')}</span>
            </div>
            <div class="lens-kv-row">
              <span class="lens-kv-key">Robots</span>
              <span class="lens-kv-val">${escapeHtml(d.robots)}</span>
            </div>
            <div class="lens-kv-row">
              <span class="lens-kv-key">X-Robots-Tag</span>
              <span class="lens-kv-val" id="lens-x-robots-val">${escapeHtml(formatXRobotsValue(state.httpHeaders))}</span>
            </div>
          </div>
        </div>
      </section>

      ${renderTechSection(d)}

      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Structured Data (${d.schemas.length})</span>
        </div>
        <div class="lens-btn-row">
          ${schemaChips || '<span class="lens-kv-key">No JSON-LD detected</span>'}
        </div>
        ${schemaViewer}
      </section>
    `;
  }

  function renderOutline(d) {
    if (!d.headings.length) {
      return '<div class="lens-empty lens-panel-enter">No headings (H1–H6) found on this page.</div>';
    }

    const skippedCount = d.headings.filter((h) => h.skipped).length;
    const h1Count = d.headings.filter((h) => h.level === 1).length;
    const warnings = [];
    if (h1Count === 0) warnings.push('No H1 heading found.');
    if (h1Count > 1) warnings.push(`Found ${h1Count} H1 tags — keep one primary H1.`);
    if (skippedCount > 0) {
      warnings.push(`Skipped heading level (${skippedCount} place${skippedCount > 1 ? 's' : ''}).`);
    }

    const warningHtml = warnings.length
      ? `<div class="lens-callout lens-callout--warn">${escapeHtml(warnings.join(' '))}</div>`
      : '';

    const items = d.headings
      .map(
        (h, idx) => `
        <div class="lens-heading-item" data-level="${h.level}" data-heading-idx="${idx}" title="Click to scroll to heading">
          <span class="lens-badge lens-badge--outline ${h.level === 1 ? 'lens-badge--accent' : ''}">${h.tag}</span>
          <span class="lens-heading-text">${escapeHtml(h.text)}</span>
          ${h.skipped ? '<span class="lens-badge lens-badge--uppercase lens-badge--warn">Skipped</span>' : ''}
        </div>
      `
      )
      .join('');

    return `
      <section class="lens-panel-enter">
        <div class="lens-section-head lens-section-head--outline">
          <span class="lens-section-label">Outline (${d.headings.length})</span>
          <div class="lens-btn-row lens-section-actions">
            <button class="lens-btn ${state.showHeadingTags ? 'is-active' : ''}" id="lens-toggle-heading-tags" aria-pressed="${state.showHeadingTags}" title="${state.showHeadingTags ? 'Hide heading tags on the page' : 'Show heading tags on the page'}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
              <span>Tags</span>
            </button>
            <button class="lens-btn" id="lens-copy-outline">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span>Copy Markdown</span>
            </button>
          </div>
        </div>
        ${warningHtml}
        <div class="lens-card lens-card--tight">
          <div class="lens-outline-list">${items}</div>
        </div>
      </section>
    `;
  }

  const DOWNLOAD_ICON =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>';
  const CHECK_ICON =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';

  function triggerImageDownload(url, btn) {
    if (!url) return;
    const markDone = () => {
      if (!btn) return;
      const originalHtml = btn.innerHTML;
      btn.classList.add('is-done');
      btn.innerHTML = btn.dataset.doneLabel ? `${CHECK_ICON}<span>Saved</span>` : CHECK_ICON;
      setTimeout(() => {
        if (!btn.isConnected) return;
        btn.classList.remove('is-done');
        btn.innerHTML = originalHtml;
      }, 1300);
    };

    try {
      chrome.runtime.sendMessage({ type: 'LENS_DOWNLOAD_IMAGE', url }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          window.open(url, '_blank', 'noopener');
          return;
        }
        markDone();
      });
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  }

  function renderSocial(d) {
    const ogTitle = d.og.title || d.title || 'Untitled page';
    const ogDesc = d.og.description || d.description || 'No description available.';
    const dims = d.og.width && d.og.height ? `${d.og.width} × ${d.og.height}` : '';

    const mediaHtml = d.og.image
      ? `<img id="lens-og-img" src="${escapeHtml(d.og.image)}" alt="" /><span class="social-dim-badge" id="lens-og-dim">${escapeHtml(dims || 'Loading…')}</span><button class="social-download-btn" type="button" data-download-url="${escapeHtml(d.og.image)}" data-done-label="true" title="Download og:image" aria-label="Download og:image">${DOWNLOAD_ICON}<span>Download</span></button>`
      : '<span class="social-media-empty">No og:image set</span>';

    const missingNotes = [];
    if (!d.og.image) missingNotes.push('Missing og:image — shares will render without a hero card.');
    if (!d.og.title || !d.og.description) {
      missingNotes.push('Missing OG title/description — platforms will fall back to page metadata.');
    }

    const calloutHtml = missingNotes.length
      ? `<div class="lens-callout lens-callout--warn">${escapeHtml(missingNotes.join(' '))}</div>`
      : '';

    return `
      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Link Share Preview</span>
          <span class="lens-pill ${d.og.twitterCard ? 'lens-pill--ok' : 'lens-pill--warn'}">
            <span class="lens-pill-dot"></span>${escapeHtml(d.og.twitterCard || 'No card tag')}
          </span>
        </div>
        <div class="social-preview">
          <div class="social-media">${mediaHtml}</div>
          <div class="social-meta">
            <div class="social-domain">${escapeHtml(d.domain)}</div>
            <div class="social-title">${escapeHtml(ogTitle)}</div>
            <div class="social-desc">${escapeHtml(ogDesc)}</div>
          </div>
        </div>
        ${calloutHtml}
      </section>

      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Open Graph Tags</span>
        </div>
        <div class="lens-card">
          <div class="lens-kv-list">
            <div class="lens-kv-row">
              <span class="lens-kv-key">og:title</span>
              <span class="lens-kv-val">${escapeHtml(d.og.title || 'Fallback to <title>')}</span>
            </div>
            <div class="lens-kv-row">
              <span class="lens-kv-key">og:description</span>
              <span class="lens-kv-val">${escapeHtml(d.og.description || 'Fallback to meta description')}</span>
            </div>
            <div class="lens-kv-row">
              <span class="lens-kv-key">og:image</span>
              <span class="lens-kv-val">${escapeHtml(d.og.image || 'Missing')}</span>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderImages(d) {
    if (!d.images.length) {
      return '<div class="lens-empty lens-panel-enter">No images found on this page.</div>';
    }

    const missingCount = d.images.filter((i) => i.missingAlt).length;
    const filtered = state.imgFilter === 'missing' ? d.images.filter((i) => i.missingAlt) : d.images;

    const rows = filtered.length
      ? filtered
          .map((img) => {
            const origIdx = d.images.indexOf(img);
            const altBlock = img.missingAlt
              ? `<span class="lens-badge lens-badge--uppercase lens-badge--err">${img.hasAltAttr ? 'Empty alt=""' : 'Missing alt'}</span>`
              : `<div class="lens-img-alt">${escapeHtml(img.alt)}</div>`;
            const downloadBtn = img.src
              ? `<button class="lens-icon-btn lens-img-download" type="button" data-download-url="${escapeHtml(img.src)}" title="Download image" aria-label="Download image">${DOWNLOAD_ICON}</button>`
              : '';
            return `
              <div class="lens-img-row" data-img-idx="${origIdx}" title="Click to locate image">
                <img class="lens-img-thumb" src="${escapeHtml(img.src)}" alt="" loading="lazy" />
                <div class="lens-img-info">
                  ${altBlock}
                  <div class="lens-img-meta">
                    <span>${img.width}×${img.height}</span>
                    <span>·</span>
                    <span>Click to locate</span>
                  </div>
                </div>
                ${downloadBtn}
              </div>
            `;
          })
          .join('')
      : '<div class="lens-empty">Every image on this page has alt text.</div>';

    return `
      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Images (${d.images.length})</span>
          <button class="lens-btn" id="lens-export-images">Export CSV</button>
        </div>
        <div class="lens-btn-row lens-btn-row--filter">
          <button class="lens-btn lens-btn--quiet ${state.imgFilter === 'all' ? 'is-active' : ''}" data-img-filter="all">All (${d.images.length})</button>
          <button class="lens-btn lens-btn--quiet ${state.imgFilter === 'missing' ? 'is-active' : ''}" data-img-filter="missing">Missing Alt (${missingCount})</button>
        </div>
        <div class="lens-img-list">${rows}</div>
      </section>
    `;
  }

  function renderLinks(d) {
    if (!d.links.length) {
      return '<div class="lens-empty lens-panel-enter">No links found on this page.</div>';
    }

    const internalCount = d.links.filter((l) => !l.external).length;
    const externalCount = d.links.filter((l) => l.external).length;
    const nofollowCount = d.links.filter((l) => l.nofollow).length;

    const filtered = d.links.filter((l) => {
      if (state.linkFilter === 'internal') return !l.external;
      if (state.linkFilter === 'external') return l.external;
      if (state.linkFilter === 'nofollow') return l.nofollow;
      return true;
    });

    const rows = filtered.length
      ? filtered
          .map(
            (link) => `
          <div class="lens-link-row">
            <div class="lens-link-top">
              <span class="lens-link-anchor">${escapeHtml(link.anchor)}</span>
              <div class="lens-badges">
                <span class="lens-badge lens-badge--uppercase">${link.external ? 'Ext' : 'Int'}</span>
                ${link.nofollow ? '<span class="lens-badge lens-badge--uppercase lens-badge--err">Nofollow</span>' : ''}
                ${link.sponsored ? '<span class="lens-badge lens-badge--uppercase lens-badge--warn">Sponsored</span>' : ''}
                ${link.weakAnchor ? '<span class="lens-badge lens-badge--uppercase lens-badge--warn">Vague</span>' : ''}
              </div>
            </div>
            <div class="lens-link-href">${escapeHtml(link.href)}</div>
          </div>
        `
          )
          .join('')
      : '<div class="lens-empty">No links match this filter.</div>';

    return `
      <section class="lens-panel-enter">
        <div class="lens-section-head">
          <span class="lens-section-label">Links (${d.links.length})</span>
          <div class="lens-btn-row">
            <button class="lens-btn lens-btn--quiet ${state.highlightLinks ? 'is-active' : ''}" id="lens-highlight-links">
              ${state.highlightLinks ? 'Highlights On' : 'Highlight'}
            </button>
            <button class="lens-btn" id="lens-export-links">CSV</button>
          </div>
        </div>
        <div class="lens-btn-row lens-btn-row--filter">
          <button class="lens-btn lens-btn--quiet ${state.linkFilter === 'all' ? 'is-active' : ''}" data-link-filter="all">All (${d.links.length})</button>
          <button class="lens-btn lens-btn--quiet ${state.linkFilter === 'internal' ? 'is-active' : ''}" data-link-filter="internal">Internal (${internalCount})</button>
          <button class="lens-btn lens-btn--quiet ${state.linkFilter === 'external' ? 'is-active' : ''}" data-link-filter="external">External (${externalCount})</button>
          <button class="lens-btn lens-btn--quiet ${state.linkFilter === 'nofollow' ? 'is-active' : ''}" data-link-filter="nofollow">Nofollow (${nofollowCount})</button>
        </div>
        <div class="lens-link-list">${rows}</div>
      </section>
    `;
  }

  function syncLinkHighlightAttributes() {
    if (!state.data) return;
    state.data.links.forEach((l) => {
      if (!l.el || !l.el.isConnected) return;
      if (l.external) l.el.setAttribute('data-lens-ext', 'true');
      if (l.nofollow) l.el.setAttribute('data-lens-nofollow', 'true');
    });
  }

  // --- On-page heading tags ----------------------------------------------
  // Badges are absolutely positioned in document coordinates inside the shadow
  // root, so the browser scrolls them natively with the page (no per-frame
  // tracking) and they never participate in the host page's layout.
  let headingBadgeLayer = null;
  let headingBadgeRaf = null;
  let headingBadgeResizeHandler = null;
  let headingBadgeObserver = null;

  function clearHeadingBadges() {
    if (headingBadgeRaf) {
      cancelAnimationFrame(headingBadgeRaf);
      headingBadgeRaf = null;
    }
    if (headingBadgeResizeHandler) {
      window.removeEventListener('resize', headingBadgeResizeHandler);
      headingBadgeResizeHandler = null;
    }
    if (headingBadgeObserver) {
      headingBadgeObserver.disconnect();
      headingBadgeObserver = null;
    }
    if (headingBadgeLayer) {
      headingBadgeLayer.remove();
      headingBadgeLayer = null;
    }
  }

  function positionHeadingBadges() {
    headingBadgeRaf = null;
    if (!headingBadgeLayer || !state.data) return;
    // The layer and the headings scroll together, so their viewport-relative
    // offset stays constant while scrolling. Measure once per layout change.
    const layerRect = headingBadgeLayer.getBoundingClientRect();
    const badges = headingBadgeLayer.children;
    state.data.headings.forEach((h, idx) => {
      const badge = badges[idx];
      if (!badge) return;
      const el = h.el;
      if (!el || !el.isConnected) {
        badge.style.display = 'none';
        return;
      }
      const rect = el.getBoundingClientRect();
      if (!rect.width && !rect.height) {
        badge.style.display = 'none';
        return;
      }
      badge.style.display = '';
      const left = rect.left - layerRect.left;
      const top = rect.top - layerRect.top;
      let x = left - 48;
      let y = top + Math.max(0, (rect.height - 20) / 2);
      if (left < 52) {
        // No left gutter — sit just above the heading instead.
        x = Math.max(4, left);
        y = Math.max(2, top - 18);
      }
      badge.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    });
  }

  function scheduleHeadingBadges() {
    if (headingBadgeRaf) return;
    headingBadgeRaf = requestAnimationFrame(positionHeadingBadges);
  }

  function syncHeadingBadges() {
    clearHeadingBadges();
    if (!state.showHeadingTags || !state.data?.headings?.length) return;

    const layer = document.createElement('div');
    layer.className = 'lens-heading-badge-layer';
    state.data.headings.forEach((h) => {
      const badge = document.createElement('span');
      badge.className = `lens-page-tag lens-page-tag--h${h.level}`;
      badge.textContent = h.tag;
      layer.appendChild(badge);
    });
    shadow.appendChild(layer);
    headingBadgeLayer = layer;

    headingBadgeResizeHandler = scheduleHeadingBadges;
    window.addEventListener('resize', headingBadgeResizeHandler, { passive: true });
    if (typeof ResizeObserver === 'function' && document.body) {
      headingBadgeObserver = new ResizeObserver(scheduleHeadingBadges);
      headingBadgeObserver.observe(document.body);
    }

    positionHeadingBadges();
  }

  function render() {
    const d = state.data;
    if (!d) return;

    renderHeader(d);

    if (state.activeTab === 'overview') bodyEl.innerHTML = renderOverview(d);
    if (state.activeTab === 'outline') bodyEl.innerHTML = renderOutline(d);
    if (state.activeTab === 'social') bodyEl.innerHTML = renderSocial(d);
    if (state.activeTab === 'images') bodyEl.innerHTML = renderImages(d);
    if (state.activeTab === 'links') bodyEl.innerHTML = renderLinks(d);

    bindDynamicEvents();
  }

  function bindDynamicEvents() {
    bindSerpEvents();
    bindVitalEvents(bodyEl);
    bindContrastEvents(bodyEl);
    bindTechEvents(bodyEl);

    bodyEl.querySelectorAll('[data-schema-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.schemaIdx);
        state.openSchemaIndex = state.openSchemaIndex === idx ? null : idx;
        render();
      });
    });

    bodyEl.querySelectorAll('[data-heading-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const h = state.data.headings[Number(row.dataset.headingIdx)];
        if (h) flashElement(h.el);
      });
    });

    const tagsBtn = shadow.getElementById('lens-toggle-heading-tags');
    if (tagsBtn) {
      tagsBtn.addEventListener('click', () => {
        state.showHeadingTags = !state.showHeadingTags;
        syncHeadingBadges();
        render();
      });
    }

    const copyBtn = shadow.getElementById('lens-copy-outline');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const md = state.data.headings
          .map((h) => `${'#'.repeat(h.level)} ${h.text}`)
          .join('\n');
        navigator.clipboard?.writeText(md).catch(() => {});
        copyBtn.innerHTML =
          '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg><span>Copied</span>';
        setTimeout(() => {
          if (state.activeTab === 'outline') render();
        }, 1400);
      });
    }

    const ogImg = shadow.getElementById('lens-og-img');
    const ogDim = shadow.getElementById('lens-og-dim');
    if (ogImg && ogDim) {
      ogImg.addEventListener('load', () => {
        if (ogImg.naturalWidth && ogImg.naturalHeight) {
          const isSmall = ogImg.naturalWidth < 1200 || ogImg.naturalHeight < 630;
          ogDim.textContent = `${ogImg.naturalWidth} × ${ogImg.naturalHeight}${isSmall ? ' · Small' : ''}`;
        }
      });
      ogImg.addEventListener('error', () => {
        ogDim.textContent = 'Image failed to load';
      });
    }

    bodyEl.querySelectorAll('[data-img-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.imgFilter = btn.dataset.imgFilter;
        render();
      });
    });

    bodyEl.querySelectorAll('[data-download-url]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerImageDownload(btn.dataset.downloadUrl, btn);
      });
    });

    bodyEl.querySelectorAll('[data-img-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const img = state.data.images[Number(row.dataset.imgIdx)];
        if (img) flashElement(img.el);
      });
    });

    const exportImgsBtn = shadow.getElementById('lens-export-images');
    if (exportImgsBtn) {
      exportImgsBtn.addEventListener('click', () => {
        downloadCsv(
          `${state.data.domain}-images.csv`,
          ['Src', 'Alt', 'Missing Alt', 'Width', 'Height'],
          state.data.images.map((i) => [i.src, i.alt, i.missingAlt ? 'Yes' : 'No', i.width, i.height])
        );
      });
    }

    bodyEl.querySelectorAll('[data-link-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.linkFilter = btn.dataset.linkFilter;
        render();
      });
    });

    const hlBtn = shadow.getElementById('lens-highlight-links');
    if (hlBtn) {
      hlBtn.addEventListener('click', () => {
        state.highlightLinks = !state.highlightLinks;
        syncLinkHighlightAttributes();
        document.documentElement.classList.toggle('lens-highlight-links', state.highlightLinks);
        render();
      });
    }

    const exportLinksBtn = shadow.getElementById('lens-export-links');
    if (exportLinksBtn) {
      exportLinksBtn.addEventListener('click', () => {
        downloadCsv(
          `${state.data.domain}-links.csv`,
          ['Anchor', 'URL', 'Type', 'Nofollow', 'Sponsored'],
          state.data.links.map((l) => [
            l.anchor,
            l.href,
            l.external ? 'External' : 'Internal',
            l.nofollow ? 'Yes' : 'No',
            l.sponsored ? 'Yes' : 'No'
          ])
        );
      });
    }
  }

  function selectTab(tabName) {
    const idx = tabs.findIndex((t) => t.dataset.tab === tabName);
    if (idx === -1) return;
    state.activeTab = tabName;
    tabs.forEach((t, i) => t.classList.toggle('is-active', i === idx));
    indicator.style.transform = `translateX(${idx * 100}%)`;
    render();
  }

  function getRouteKey() {
    try {
      const u = new URL(window.location.href);
      u.hash = '';
      return u.href;
    } catch {
      return window.location.href.split('#')[0];
    }
  }

  let lastRouteKey = getRouteKey();
  let routePollId = null;
  let spaScanTimer = null;
  let spaSettleTimer = null;

  function clearSpaTimers() {
    if (spaScanTimer) {
      clearTimeout(spaScanTimer);
      spaScanTimer = null;
    }
    if (spaSettleTimer) {
      clearTimeout(spaSettleTimer);
      spaSettleTimer = null;
    }
  }

  function getDomSnapshot() {
    const h1 = document.querySelector('h1');
    return [
      document.title || '',
      document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '',
      document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
      h1 ? (h1.textContent || '').trim() : '',
      document.body ? document.body.childElementCount : 0
    ].join('|');
  }

  function scanAndRender() {
    if (typeof window.__LENS_EXTRACT__ !== 'function') return;
    lastRouteKey = getRouteKey();
    const token = ++state.scanToken;
    state.openSchemaIndex = null;
    state.techExpanded = new Set();
    state.contrastExpanded = false;
    state.serpDraft = { title: null, desc: null };
    state.data = window.__LENS_EXTRACT__();
    state.httpHeaders = { loading: true, xRobotsTag: '', status: null, unavailable: false };
    if (state.highlightLinks) syncLinkHighlightAttributes();
    syncHeadingBadges();
    render();

    if (typeof window.__LENS_FETCH_HEADERS__ === 'function') {
      window.__LENS_FETCH_HEADERS__().then((headers) => {
        if (token !== state.scanToken || !state.data) return;
        state.httpHeaders = { loading: false, ...headers };
        renderHeader(state.data);
        const valEl = shadow.getElementById('lens-x-robots-val');
        if (valEl) {
          valEl.textContent = formatXRobotsValue(state.httpHeaders);
        }
        if (typeof window.__LENS_DETECT_TECH__ === 'function') {
          state.data.tech = window.__LENS_DETECT_TECH__(state.httpHeaders.headers || null);
          if (state.activeTab === 'overview') refreshTechInPlace();
        }
      });
    }
  }

  function handleRouteChange() {
    if (root.classList.contains('is-hidden')) return;
    const nextRoute = getRouteKey();
    if (nextRoute === lastRouteKey) return;
    lastRouteKey = nextRoute;

    clearSpaTimers();
    // Wait briefly for SPA frameworks to swap DOM & head metadata
    spaScanTimer = setTimeout(() => {
      if (root.classList.contains('is-hidden')) return;
      scanAndRender();
      const firstSnap = getDomSnapshot();

      // Catch slower async route transitions without unnecessary re-renders
      spaSettleTimer = setTimeout(() => {
        if (root.classList.contains('is-hidden')) return;
        if (getDomSnapshot() !== firstSnap) {
          scanAndRender();
        }
      }, 900);
    }, 300);
  }

  function startRouteWatcher() {
    lastRouteKey = getRouteKey();
    if (!routePollId) {
      routePollId = setInterval(handleRouteChange, 450);
    }
  }

  function stopRouteWatcher() {
    clearSpaTimers();
    if (routePollId) {
      clearInterval(routePollId);
      routePollId = null;
    }
  }

  function hidePanel() {
    stopRouteWatcher();
    clearHeadingBadges();
    root.classList.add('is-hidden');
  }

  function showPanel() {
    root.classList.remove('is-hidden');
    scanAndRender();
    startRouteWatcher();
  }

  window.__LENS_TOGGLE__ = () => {
    if (root.classList.contains('is-hidden')) {
      showPanel();
    } else {
      hidePanel();
    }
  };

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.tab));
  });

  const COPY_ICON =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
  let copySummaryTimer = null;

  copySummaryBtn.addEventListener('click', () => {
    if (!state.data) return;
    const summary = buildAuditSummaryMarkdown(state.data);
    navigator.clipboard?.writeText(summary).catch(() => {});
    copySummaryBtn.classList.add('is-done');
    copySummaryBtn.innerHTML = CHECK_ICON;
    copySummaryBtn.title = 'Copied Markdown summary!';
    if (copySummaryTimer) clearTimeout(copySummaryTimer);
    copySummaryTimer = setTimeout(() => {
      copySummaryBtn.classList.remove('is-done');
      copySummaryBtn.innerHTML = COPY_ICON;
      copySummaryBtn.title = 'Copy Audit Summary (Markdown)';
    }, 1400);
  });

  refreshBtn.addEventListener('click', () => scanAndRender());
  closeBtn.addEventListener('click', () => hidePanel());

  // Keyboard shortcuts (1-5 and Esc) when not typing inside a page or Lens input
  document.addEventListener('keydown', (e) => {
    if (root.classList.contains('is-hidden')) return;
    const active = shadow.activeElement || document.activeElement;
    const tag = (active?.tagName || '').toLowerCase();
    const isTyping =
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      active?.isContentEditable;
    if (isTyping) {
      if (e.key === 'Escape' && shadow.activeElement) {
        shadow.activeElement.blur();
      }
      return;
    }

    if (e.key === 'Escape') {
      hidePanel();
    } else if (/^[1-9]$/.test(e.key)) {
      const tab = tabs[Number(e.key) - 1];
      if (tab) selectTab(tab.dataset.tab);
    }
  });

  // Smooth pointer dragging
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let initLeft = 0;
  let initTop = 0;

  dragHandle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    const rect = root.getBoundingClientRect();
    initLeft = rect.left;
    initTop = rect.top;
    startX = e.clientX;
    startY = e.clientY;
    root.style.left = `${initLeft}px`;
    root.style.top = `${initTop}px`;
    root.style.right = 'auto';
    root.classList.add('is-dragging');
    dragHandle.setPointerCapture(e.pointerId);
  });

  dragHandle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const nextLeft = Math.max(
      8,
      Math.min(window.innerWidth - root.offsetWidth - 8, initLeft + (e.clientX - startX))
    );
    const nextTop = Math.max(
      8,
      Math.min(window.innerHeight - 60, initTop + (e.clientY - startY))
    );
    root.style.left = `${nextLeft}px`;
    root.style.top = `${nextTop}px`;
  });

  dragHandle.addEventListener('pointerup', () => {
    dragging = false;
    root.classList.remove('is-dragging');
  });

  // Wheel anywhere over the panel scrolls the body, never the host page.
  // Listens on document (capture) so page-level scroll hijackers can't get the
  // event first; composedPath() reveals the real inner target through the shadow root.
  root.dataset.lensWheelGuard = 'v2';

  document.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return; // leave pinch-zoom / page zoom alone

    const path = e.composedPath();
    if (!path.includes(root)) return; // pointer isn't over the panel

    // Block page scroll handlers even on the native path, or sites with custom
    // scroll libraries (Lenis, Locomotive, etc.) move the page behind the panel.
    e.stopPropagation();

    const lineHeight = 16;
    const unit = e.deltaMode === 1 ? lineHeight : e.deltaMode === 2 ? bodyEl.clientHeight : 1;
    const deltaY = e.deltaY * unit;

    const atTop = bodyEl.scrollTop <= 0;
    const atBottom = bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 1;
    const canScroll = deltaY < 0 ? !atTop : deltaY > 0 ? !atBottom : false;

    if (bodyEl.contains(path[0]) && canScroll) return; // native scroll is fine

    e.preventDefault(); // absorb: no chaining to the page
    bodyEl.scrollTop += deltaY;
  }, { passive: false, capture: true });

  // SPA navigation listeners (complementing the active-panel URL watcher)
  window.addEventListener('popstate', handleRouteChange);
  if (window.navigation && typeof window.navigation.addEventListener === 'function') {
    window.navigation.addEventListener('navigatesuccess', handleRouteChange);
  }

  // Live Core Web Vitals updates (e.g. INP measured on click, late LCP/CLS)
  if (typeof window.__LENS_ON_VITALS_UPDATE__ === 'function') {
    window.__LENS_ON_VITALS_UPDATE__((nextVitals) => {
      if (!state.data) return;
      state.data.vitals = nextVitals;
      if (!root.classList.contains('is-hidden')) {
        refreshVitalsSectionInPlace();
      }
    });
  }

  scanAndRender();
  startRouteWatcher();
})();
