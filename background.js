// Lens — Background Service Worker (Manifest V3)
// Clicking the toolbar icon injects Lens once per tab, then toggles it cleanly.

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id || !tab.url) return;

  // Ignore Chrome internal pages where content scripts cannot run
  if (/^(chrome|chrome-extension|edge|about):/i.test(tab.url)) {
    return;
  }

  try {
    const [{ result: alreadyMounted }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (window.__LENS_TOGGLE__) {
          window.__LENS_TOGGLE__();
          return true;
        }
        return false;
      }
    });

    if (!alreadyMounted) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['extractor.js', 'overlay.js']
      });
    }
  } catch (err) {
    console.warn('[Lens] Could not inject into this page:', err);
  }
});
