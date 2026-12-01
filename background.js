// Lens — Background Service Worker (Manifest V3)
// Toggles the floating overlay cleanly when the user clicks the extension icon.

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;

  // Ignore browser internal pages where content scripts cannot run
  if (tab.url && /^(chrome|chrome-extension|edge|about):/i.test(tab.url)) {
    return;
  }

  try {
    const [{ result: alreadyMounted }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (typeof window.__LENS_TOGGLE__ === 'function') {
          window.__LENS_TOGGLE__();
          return true;
        }
        return false;
      }
    });

    if (!alreadyMounted) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['techrules.js', 'extractor.js', 'overlay.js']
      });
    }
  } catch (err) {
    console.warn('[Lens] Could not inject into this page:', err);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  // Content scripts cannot reliably read chrome-extension:// resources on every
  // host page, so the worker (which runs on the extension origin) does it.
  if (msg?.type === 'LENS_GET_STYLES') {
    Promise.all(
      ['tokens.css', 'overlay.css'].map((file) =>
        fetch(chrome.runtime.getURL(file)).then((res) => res.text())
      )
    )
      .then((parts) => sendResponse({ ok: true, css: parts.join('\n') }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg?.type !== 'LENS_DOWNLOAD_IMAGE' || typeof msg.url !== 'string') {
    return;
  }

  const url = msg.url.trim();
  if (!/^(https?:|data:image\/)/i.test(url)) {
    sendResponse({ ok: false, error: 'Unsupported image URL' });
    return;
  }

  const options = { url, saveAs: false };
  if (url.startsWith('data:image/')) {
    const match = url.match(/^data:image\/([a-z0-9+.-]+);/i);
    const ext = match ? match[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg') : 'png';
    options.filename = `lens-image.${ext}`;
  }

  chrome.downloads.download(options, (downloadId) => {
    if (chrome.runtime.lastError || !downloadId) {
      sendResponse({ ok: false, error: chrome.runtime.lastError?.message || 'Download failed' });
    } else {
      sendResponse({ ok: true, downloadId });
    }
  });

  return true;
});
