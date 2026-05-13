// background.js — Service Worker

// ── Panel: window-scoped ─────────────────────────────────────────────────────
// The side panel is opened at the WINDOW level (no tabId) so Chrome keeps it
// visible when the user switches between tabs. Each browser window gets its own
// independent sidebar instance; note isolation is handled by workspace IDs in
// sidebar.js, not by panel visibility.

chrome.runtime.onInstalled.addListener(() => {
  // Disable auto-open on icon click — we open the panel manually below
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
});

// Icon click → enable globally and open for this window.
// Using windowId (not tabId) makes Chrome keep the panel visible across tab switches.
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.setOptions(
    { path: 'sidebar.html', enabled: true },
    () => { chrome.sidePanel.open({ windowId: tab.windowId }); }
  );
});

// ── Tab event notifications ───────────────────────────────────────────────────
// These messages are used ONLY to update the informational header label in the
// sidebar. They no longer trigger a note content reload.

// Notify sidebar when the user switches tabs
chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    chrome.runtime.sendMessage({
      type:     'TAB_CHANGED',
      windowId: activeInfo.windowId,
      url:      tab.url,
      title:    tab.title
    }).catch(() => {}); // sidebar may not be open — ignore error
  });
});

// Notify sidebar when the active tab finishes loading a new URL
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active) {
    chrome.runtime.sendMessage({
      type:     'TAB_UPDATED',
      windowId: tab.windowId,
      url:      tab.url,
      title:    tab.title
    }).catch(() => {});
  }
});
