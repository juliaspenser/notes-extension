// sidebar.js — QuickNotes sidebar logic

const AUTOSAVE_DELAY = 100; // ms — near-instant autosave

// ─── Workspace isolation ─────────────────────────────
// Each browser window gets a stable workspaceId persisted in chrome.storage.local,
// keyed by windowId. This survives panel close/reopen AND browser restarts:
// the same window number → same workspace → same notes.
// Two windows never share a workspace because they have different windowIds.
let workspaceId        = null; // set in initWorkspace(), called from init()
let STORAGE_KEY_NOTES  = null;
let STORAGE_KEY_PAGES  = null;
let STORAGE_KEY_ACTIVE = null;
const STORAGE_KEY_WS_MAP   = 'qn_ws_map';   // { windowId → workspaceId }
const STORAGE_KEY_WS_INDEX = 'qn_ws_index'; // { workspaceId → lastActiveTs } for cleanup

// ─── State ───────────────────────────────────────────
let pages = [];          // [{id, title}]
let activePageId = null;
let notes = {};          // { pageId: 'content string' }
let currentTabTitle = '';
let ownWindowId = null;  // This sidebar's window — used to ignore foreign tab events
let autosaveTimer = null;
let pendingExport = false; // true when editor has content typed since last file export

// ─── DOM refs ────────────────────────────────────────
const editor          = document.getElementById('editor');
const notesTabs       = document.getElementById('notesTabs');
const btnAddTab       = document.getElementById('btnAddTab');
const btnSaveFile     = document.getElementById('btnSaveFile');
const btnLoadFile     = document.getElementById('btnLoadFile');
const fileInput       = document.getElementById('fileInput');
const btnSettings     = document.getElementById('btnSettings');
const btnSearch       = document.getElementById('btnSearch');
const searchBar       = document.getElementById('searchBar');
const searchInput     = document.getElementById('searchInput');
const searchCount     = document.getElementById('searchCount');
const btnCloseSearch  = document.getElementById('btnCloseSearch');
const currentTabLabel = document.getElementById('currentTabLabel');
const savedIndicator  = document.getElementById('savedIndicator');
const savedText       = document.getElementById('savedText');
const wordCount       = document.getElementById('wordCount');
const charCount       = document.getElementById('charCount');
const clearModal      = document.getElementById('clearModal');
const clearCancel     = document.getElementById('clearCancel');
const clearConfirm    = document.getElementById('clearConfirm');
const toastContainer  = document.getElementById('toastContainer');
const btnPreview      = document.getElementById('btnPreview');
const previewPane     = document.getElementById('previewPane');
const btnCopy         = document.getElementById('btnCopy');
const btnEmoji        = document.getElementById('btnEmoji');
const emojiPicker     = document.getElementById('emojiPicker');
const emojiCats       = document.getElementById('emojiCats');
const emojiGrid       = document.getElementById('emojiGrid');

// ─── Emoji data ───────────────────────────────────────
const EMOJI_CATEGORIES = [
  { label: '😀', emojis: ['😀','😁','😂','🤣','😃','😄','😅','😆','😇','🥰','😉','😊','😋','😌','😍','🥳','😎','🤩','😏','😒','😞','😔','😟','😕','🙁','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤯','😳','🥵','🥶','😱','😨','😰','😓','🤗','🤔','🤭','🤫','🤥','😶','😐','😑','😬','🙄','😯','😦','😧','😮','😲','🥱','😴','🤤','😪','😵','🤐','🥴','🤢','🤧','😷','🤒','🤕','🤠','🥸','🤡','👻','💀','☠️','👾','🤖','😺','😸','😹','😻','😼','😽','🙀','😿','😾'] },
  { label: '❤️', emojis: ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','💋','🫀','♥️','🌹','🌷','💐'] },
  { label: '👋', emojis: ['👋','🤚','🖐️','✋','🖖','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✌️','🤞','🤟','🤘','💪','🫶','🫂','🧠','👀','👁️','👃','👅','💪','🦶','🦵','🦴','🦷'] },
  { label: '🐶', emojis: ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🙈','🙉','🙊','🐔','🐧','🐦','🐤','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🦋','🐌','🐞','🐜','🦀','🐡','🐟','🐠','🐬','🐳','🦈','🐊','🐘','🦒','🦘','🦔','🐇','🦝','🦥','🐿️','🦫'] },
  { label: '🍕', emojis: ['🍕','🍔','🌮','🌯','🥗','🍜','🍝','🍣','🍤','🍙','🍚','🥟','🍦','🍧','🍨','🍩','🍪','🎂','🍰','🧁','🍫','🍬','🍭','☕','🍵','🧋','🧃','🥤','🍷','🍸','🍹','🍺','🍻','🥂','🥃','🍾','🧊','🫖','🍓','🍒','🍑','🥭','🍍','🥥','🍇','🍉','🍊','🍋','🍌','🍎','🍏','🥝'] },
  { label: '⚽', emojis: ['⚽','🏀','🏈','⚾','🎾','🏐','🏉','🎱','🏓','🏸','🥊','🏊','🏄','🚵','🚴','🏋️','🤸','🤺','🏆','🥇','🥈','🥉','🏅','🎖️','🎭','🎨','🎬','🎤','🎧','🎵','🎶','🎸','🎹','🎺','🎷','🪗','🥁','🎲','🎯','🎮','🎰','🎳'] },
  { label: '✅', emojis: ['✅','❌','❓','❗','💯','🔥','⭐','🌟','✨','💥','💡','🔔','💬','💭','🎁','🎀','🔑','💎','🚀','🛸','🌈','☀️','🌙','⚡','🌊','💧','🌸','🌺','🍀','🌿','🍁','❄️','🎉','🎊','🧨','🎃','🎄','📌','📎','✏️','📝','📋','📅','🔍','🔒','🔓','💰','💸','📱','💻','⌚','📷','🔋','🔌','🧲','⚙️','🛠️','🎯'] },
];

let emojiPickerOpen    = false;
let activeCategoryIdx  = 0;

// ─── Preview mode ─────────────────────────────────────
let previewMode = false;

function togglePreview() {
  previewMode = !previewMode;
  if (previewMode) {
    previewPane.innerHTML = renderMarkdown(editor.value);
    previewPane.classList.add('active');
    editor.style.display = 'none';
    btnPreview.textContent = 'Edit';
    btnPreview.classList.add('preview-active');
  } else {
    previewPane.classList.remove('active');
    editor.style.display = '';
    editor.focus();
    btnPreview.textContent = 'Preview';
    btnPreview.classList.remove('preview-active');
  }
}

btnPreview.addEventListener('click', togglePreview);

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'P') {
    e.preventDefault();
    togglePreview();
  }
});

// Click on preview → back to edit
previewPane.addEventListener('click', () => {
  if (previewMode) togglePreview();
});

// ─── Markdown renderer ────────────────────────────────
function renderMarkdown(raw) {
  if (!raw.trim()) return '<p style="color:var(--text-muted)">Nothing to preview yet.</p>';

  const esc = s => s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Step 1: extract fenced code blocks into placeholders so inner content
  // is not processed by any other rule
  const codeBlocks = [];
  let text = raw.replace(/```([\s\S]*?)```/g, (_, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(esc(code.trim()));
    return `\x01CODEBLOCK${idx}\x01`;
  });

  // Step 2: process line by line
  const lines = text.split('\n');
  const out   = [];
  let inList  = false;

  for (const line of lines) {
    // Restore fenced code block
    const cbm = line.match(/^\x01CODEBLOCK(\d+)\x01$/);
    if (cbm) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<pre><code>${codeBlocks[+cbm[1]]}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (line.trim() === '---') {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push('<hr>');
      continue;
    }

    // Escape HTML on this line (after code-block and hr checks)
    const safe = esc(line);

    // H2
    const m2 = safe.match(/^## (.+)/);
    if (m2) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2>${inlineFmt(m2[1])}</h2>`);
      continue;
    }

    // H1
    const m1 = safe.match(/^# (.+)/);
    if (m1) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h1>${inlineFmt(m1[1])}</h1>`);
      continue;
    }

    // Bullet list item
    const ml = safe.match(/^- (.+)/);
    if (ml) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inlineFmt(ml[1])}</li>`);
      continue;
    }

    // Close list when encountering a non-list line
    if (inList && safe.trim()) { out.push('</ul>'); inList = false; }

    // Empty line → small gap
    if (!safe.trim()) {
      out.push('<div class="md-gap"></div>');
      continue;
    }

    // Regular paragraph
    out.push(`<p>${inlineFmt(safe)}</p>`);
  }

  if (inList) out.push('</ul>');
  return out.join('');
}

// Apply inline formatting: code, bold, italic, strikethrough, timestamps
function inlineFmt(text) {
  // Inline code (protect from further rules)
  const inlineCode = [];
  text = text.replace(/`([^`]+)`/g, (_, c) => {
    const idx = inlineCode.length;
    inlineCode.push(`<code>${c}</code>`);
    return `\x01IC${idx}\x01`;
  });
  // Bold **text**
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic _text_ (not inside words)
  text = text.replace(/(?<![a-zA-Z0-9])_([^_\n]+?)_(?![a-zA-Z0-9])/g, '<em>$1</em>');
  // Strikethrough ~~text~~
  text = text.replace(/~~(.+?)~~/g, '<del>$1</del>');
  // Timestamp [...]
  text = text.replace(/\[([^\]]+)\]/g, '<span class="md-ts">[$1]</span>');
  // Restore inline code
  text = text.replace(/\x01IC(\d+)\x01/g, (_, i) => inlineCode[+i]);
  return text;
}

// ─── Init ─────────────────────────────────────────────
async function init() {
  // 1. Find out which window this sidebar belongs to — required for workspace isolation
  ownWindowId = await new Promise(resolve =>
    chrome.windows.getCurrent(win => resolve(win.id))
  );

  // 2. Resolve (or create) the persistent workspace for this window
  await initWorkspace();

  // 3. Get the active tab title for the informational header label
  const tabs = await new Promise(resolve =>
    chrome.tabs.query({ active: true, windowId: ownWindowId }, t => resolve(t))
  );
  if (tabs && tabs[0]) {
    currentTabTitle = tabs[0].title || tabs[0].url || 'Untitled';
    currentTabLabel.textContent = currentTabTitle;
  }

  // 4. Load persisted data and clean up stale workspaces in the background
  await loadStorage();
  touchAndCleanWorkspaces(); // fire-and-forget

  // Ensure at least one page; name it after the current tab if possible
  if (pages.length === 0) {
    const title = currentTabTitle ? currentTabTitle.slice(0, 25).trim() : 'Note 1';
    pages = [{ id: genId(), title: title || 'Note 1' }];
    activePageId = pages[0].id;
  }

  renderPageTabs();
  setActivePage(activePageId);

  // 5. Listen for tab changes — update the header label only.
  //    Note content is NOT reloaded; the sidebar is tab-independent.
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type !== 'TAB_CHANGED' && msg.type !== 'TAB_UPDATED') return;
    if (msg.windowId !== ownWindowId) return; // ignore events from other windows

    currentTabTitle = msg.title || msg.url || 'Untitled';
    currentTabLabel.textContent = currentTabTitle;
  });
}

// Look up (or create) the workspaceId for ownWindowId, then set storage key constants.
//
// Session-restore logic: when the browser restarts and restores tabs, Chrome assigns
// a NEW windowId to the restored window. The old windowId→workspaceId mapping is now
// "orphaned" — the notes are safe in storage but no window points to them.
//
// Fix: if no mapping exists for ownWindowId, query all currently open windows and
// find orphaned workspaces (those whose windowId is no longer open). Adopt the most
// recently active orphaned workspace instead of creating a new empty one. This way
// notes survive a browser restart + session restore automatically.
async function initWorkspace() {
  // Get the set of all currently open window IDs
  const openWindowIds = await new Promise(resolve =>
    chrome.windows.getAll({}, wins => resolve(new Set(wins.map(w => w.id))))
  );

  return new Promise(resolve => {
    chrome.storage.local.get([STORAGE_KEY_WS_MAP, STORAGE_KEY_WS_INDEX], result => {
      const map   = result[STORAGE_KEY_WS_MAP]   || {};
      const index = result[STORAGE_KEY_WS_INDEX] || {};

      if (!map[ownWindowId]) {
        // Collect orphaned workspaces: in the map but their window is no longer open
        const orphaned = Object.entries(map)
          .filter(([wid]) => !openWindowIds.has(+wid))
          .map(([wid, wsId]) => ({ wid, wsId, ts: index[wsId] || 0 }))
          .sort((a, b) => b.ts - a.ts); // most recently active first

        if (orphaned.length > 0) {
          // Adopt the most recently used orphaned workspace and clean up the stale entry
          const { wid: staleWid, wsId: adoptedId } = orphaned[0];
          delete map[staleWid];
          map[ownWindowId] = adoptedId;
        } else {
          // No orphaned workspaces — this is a genuinely new window
          map[ownWindowId] = 'ws_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        }
        chrome.storage.local.set({ [STORAGE_KEY_WS_MAP]: map });
      }

      workspaceId        = map[ownWindowId];
      STORAGE_KEY_NOTES  = `qn_notes_${workspaceId}`;
      STORAGE_KEY_PAGES  = `qn_pages_${workspaceId}`;
      STORAGE_KEY_ACTIVE = `qn_active_${workspaceId}`;
      resolve();
    });
  });
}

// ─── Storage ─────────────────────────────────────────
async function loadStorage() {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY_NOTES, STORAGE_KEY_PAGES, STORAGE_KEY_ACTIVE], (result) => {
      notes        = result[STORAGE_KEY_NOTES]  || {};
      pages        = result[STORAGE_KEY_PAGES]  || [];
      activePageId = result[STORAGE_KEY_ACTIVE] || null;

      // ── Migrate old per-tab storage format ──────────────────────────────
      // Old: notes[pageId] = { 'global': '...', 'tab_1234': '...' }
      // New: notes[pageId] = '...'   (a plain string, tab-independent)
      // Strategy: prefer 'global' content; otherwise take the first non-empty tab entry.
      let migrated = false;
      for (const [pageId, value] of Object.entries(notes)) {
        if (typeof value === 'object' && value !== null) {
          notes[pageId] = value['global'] || Object.values(value).find(v => v) || '';
          migrated = true;
        }
      }
      if (migrated) chrome.storage.local.set({ [STORAGE_KEY_NOTES]: notes });

      resolve();
    });
  });
}

function saveStorage() {
  chrome.storage.local.set({
    [STORAGE_KEY_NOTES]:  notes,
    [STORAGE_KEY_PAGES]:  pages,
    [STORAGE_KEY_ACTIVE]: activePageId
  });
}

// Remove workspace data that hasn't been active for more than 14 days.
// Also registers this workspace as active right now.
async function touchAndCleanWorkspaces() {
  const result = await new Promise(r => chrome.storage.local.get(STORAGE_KEY_WS_INDEX, r));
  const index  = result[STORAGE_KEY_WS_INDEX] || {};
  const now    = Date.now();
  const maxAge = 14 * 24 * 60 * 60 * 1000; // 14 days

  const keysToDelete = [];
  for (const [id, ts] of Object.entries(index)) {
    if (id !== workspaceId && now - ts > maxAge) {
      keysToDelete.push(`qn_notes_${id}`, `qn_pages_${id}`, `qn_active_${id}`);
      delete index[id];
    }
  }
  index[workspaceId] = now;
  if (keysToDelete.length) chrome.storage.local.remove(keysToDelete);
  chrome.storage.local.set({ [STORAGE_KEY_WS_INDEX]: index });
}

// ─── Pages (note tabs) ───────────────────────────────
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function setActivePage(pageId) {
  activePageId = pageId;
  renderPageTabs();
  loadEditorContent();
  saveStorage();
}

function renderPageTabs() {
  // Remove existing tab buttons (keep the add button)
  [...notesTabs.querySelectorAll('.note-tab')].forEach(el => el.remove());

  pages.forEach(page => {
    const tab = document.createElement('button');
    tab.className = 'note-tab' + (page.id === activePageId ? ' active' : '');
    tab.dataset.id = page.id;

    const label = document.createElement('span');
    label.className = 'tab-title';
    label.textContent = page.title;
    label.style.cssText = 'outline:none;cursor:text;min-width:4px;';

    // ── Rename: click on the label of the ACTIVE tab enters edit mode ──
    // For inactive tabs the click is handled by the tab button below.
    label.addEventListener('click', (e) => {
      if (page.id !== activePageId) return; // inactive: let tab button handle it
      e.stopPropagation();
      if (label.contentEditable === 'true') return; // already editing
      startRename(label, page);
    });

    label.addEventListener('blur', () => {
      label.contentEditable = 'false';
      const newTitle = label.textContent.trim() || page.title;
      page.title = newTitle;
      label.textContent = newTitle;
      saveStorage();
    });

    label.addEventListener('keydown', (e) => {
      if (e.key === 'Enter')  { e.preventDefault(); label.blur(); }
      if (e.key === 'Escape') { label.textContent = page.title; label.blur(); }
    });

    // Prevent clicks inside the editable label from bubbling to the tab button
    label.addEventListener('mousedown', (e) => {
      if (label.contentEditable === 'true') e.stopPropagation();
    });

    const closeBtn = document.createElement('span');
    closeBtn.className = 'close-tab';
    closeBtn.innerHTML = '✕';
    closeBtn.title = 'Close page';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closePage(page.id);
    });

    tab.appendChild(label);
    tab.appendChild(closeBtn);

    // Tab button click: switch to this page only if it's not already active.
    // Skipping the re-render when already active prevents DOM recreation mid-rename.
    tab.addEventListener('click', (e) => {
      if (e.target === closeBtn) return;
      if (label.contentEditable === 'true') return;
      if (page.id === activePageId) return; // already active — nothing to do
      setActivePage(page.id);
    });

    notesTabs.insertBefore(tab, btnAddTab);
  });
}

function startRename(label, page) {
  label.contentEditable = 'true';
  label.focus();
  // Select all text so user can type a replacement immediately
  const range = document.createRange();
  range.selectNodeContents(label);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// New page: default name comes from the current browser tab title
function addPage() {
  const tabTitle = currentTabTitle ? currentTabTitle.slice(0, 25).trim() : '';
  const title    = tabTitle || `Note ${pages.length + 1}`;
  const page     = { id: genId(), title };
  pages.push(page);
  setActivePage(page.id);
}

function closePage(pageId) {
  if (pages.length === 1) { showToast('Cannot close the last note page.', 'warn'); return; }
  const idx = pages.findIndex(p => p.id === pageId);
  pages.splice(idx, 1);
  delete notes[pageId];
  if (activePageId === pageId) {
    setActivePage(pages[Math.max(0, idx - 1)].id);
  } else {
    renderPageTabs();
    saveStorage();
  }
}

// ─── Editor content ──────────────────────────────────
// Notes are stored as plain strings keyed by pageId only — no tab coupling.

function loadEditorContent() {
  editor.value = notes[activePageId] || '';
  updateStats();
  markSaved();
  pendingExport = false;
  if (previewMode) previewPane.innerHTML = renderMarkdown(editor.value);
}

function saveEditorContent() {
  notes[activePageId] = editor.value;
  saveStorage();
  markSaved();
}

// ─── Auto-save ───────────────────────────────────────
// Update in-memory immediately on every keystroke so switching note pages never
// loses text. Flush to chrome.storage with a short debounce to avoid I/O spam.
editor.addEventListener('input', () => {
  notes[activePageId] = editor.value; // in-memory save — immediate

  if (editor.value.trim()) pendingExport = true; // new content typed — warn before close
  markSaved(); // data is safe in memory right now
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveStorage, AUTOSAVE_DELAY);

  updateStats();
  if (searchBar.classList.contains('visible')) highlightSearch();
  if (previewMode) previewPane.innerHTML = renderMarkdown(editor.value);
});

function markSaved() {
  savedIndicator.className = 'saved-indicator saved';
  savedText.textContent    = 'Saved';
}

function updateStats() {
  const text  = editor.value;
  const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
  wordCount.textContent = `${words} word${words !== 1 ? 's' : ''}`;
  charCount.textContent = `${text.length} char${text.length !== 1 ? 's' : ''}`;
}

// ─── Save to file ────────────────────────────────────
btnSaveFile.addEventListener('click', saveToFile);

function saveToFile() {
  const text = editor.value;
  if (!text.trim()) { showToast('Nothing to save — note is empty.', 'warn'); return; }

  const page    = pages.find(p => p.id === activePageId);
  const slugify = s => s.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '');
  const filename = `${slugify(page?.title || 'note')}.txt`;

  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  pendingExport = false;
  showToast(`✓ Saved as "${filename}"`, 'success');
}

// ─── Load from file ──────────────────────────────────
btnLoadFile.addEventListener('click', () => {
  fileInput.value = ''; // reset so the same file can be re-selected
  fileInput.click();
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    const content = e.target.result;
    // Use filename without extension as the note tab title (max 30 chars)
    const title = file.name.replace(/\.[^.]+$/, '').slice(0, 30) || file.name;
    loadFileAsPage(title, content);
  };
  reader.onerror = () => showToast('Failed to read file.', 'warn');
  reader.readAsText(file, 'UTF-8');
});

function loadFileAsPage(title, content) {
  const page = { id: genId(), title };
  pages.push(page);
  notes[page.id] = content;
  setActivePage(page.id);
  showToast(`✓ Loaded "${title}"`, 'success');
}

// ─── Toolbar actions ──────────────────────────────────
document.querySelectorAll('[data-action]').forEach(btn => {
  btn.addEventListener('click', () => applyFormat(btn.dataset.action));
});

function applyFormat(action) {
  const start    = editor.selectionStart;
  const end      = editor.selectionEnd;
  const selected = editor.value.slice(start, end);
  const before   = editor.value.slice(0, start);
  const after    = editor.value.slice(end);

  let insert = '';
  let cursorOffset = 0;

  switch (action) {
    case 'bold':      insert = `**${selected || 'bold text'}**`; cursorOffset = selected ? 0 : -2; break;
    case 'italic':    insert = `_${selected || 'italic text'}_`; cursorOffset = selected ? 0 : -1; break;
    case 'strike':    insert = `~~${selected || 'text'}~~`;      cursorOffset = selected ? 0 : -2; break;
    case 'h1':        insert = `\n# ${selected || 'Heading 1'}`; break;
    case 'h2':        insert = `\n## ${selected || 'Heading 2'}`; break;
    case 'ul':        insert = `\n- ${selected || 'item'}`;      break;
    case 'code':      insert = selected.includes('\n')
      ? `\`\`\`\n${selected || 'code'}\n\`\`\``
      : `\`${selected || 'code'}\``;
      cursorOffset = selected ? 0 : -1; break;
    case 'hr':        insert = `\n---\n`; break;
    case 'timestamp': insert = `[${new Date().toLocaleString()}] `; break;
  }

  editor.value = before + insert + after;
  const pos = start + insert.length + cursorOffset;
  editor.setSelectionRange(pos, pos);
  editor.focus();

  // Same immediate in-memory save as the input handler
  notes[activePageId] = editor.value;
  markSaved();
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveStorage, AUTOSAVE_DELAY);
  updateStats();
}

// ─── Search ───────────────────────────────────────────
btnSearch.addEventListener('click', toggleSearch);
btnCloseSearch.addEventListener('click', closeSearch);
searchInput.addEventListener('input', highlightSearch);

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); toggleSearch(); }
  if (e.key === 'Escape') { closeSearch(); closeEmojiPicker(); }
});

function toggleSearch() {
  if (searchBar.classList.contains('visible')) {
    closeSearch();
  } else {
    searchBar.classList.add('visible');
    searchInput.focus();
    highlightSearch();
  }
}

function closeSearch() {
  searchBar.classList.remove('visible');
  searchInput.value   = '';
  searchCount.textContent = '';
}

function highlightSearch() {
  const query = searchInput.value.trim().toLowerCase();
  if (!query) { searchCount.textContent = ''; return; }
  const text = editor.value.toLowerCase();
  let count = 0, idx = 0;
  while ((idx = text.indexOf(query, idx)) !== -1) { count++; idx += query.length; }
  searchCount.textContent = count > 0 ? `${count} match${count > 1 ? 'es' : ''}` : 'No matches';
}

// ─── Copy to clipboard ───────────────────────────────
btnCopy.addEventListener('click', copyToClipboard);

function copyToClipboard() {
  const text = editor.value;
  if (!text.trim()) { showToast('Nothing to copy — note is empty.', 'warn'); return; }
  navigator.clipboard.writeText(text).then(() => {
    // Brief visual flash on the button
    btnCopy.classList.add('copied');
    setTimeout(() => btnCopy.classList.remove('copied'), 1200);
    showToast('✓ Copied to clipboard', 'success');
  }).catch(() => {
    showToast('Failed to copy.', 'warn');
  });
}

// ─── Emoji picker ─────────────────────────────────────
btnEmoji.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleEmojiPicker();
});

// Close picker when clicking anywhere outside it
document.addEventListener('click', (e) => {
  if (emojiPickerOpen && !emojiPicker.contains(e.target) && e.target !== btnEmoji) {
    closeEmojiPicker();
  }
});

function toggleEmojiPicker() {
  emojiPickerOpen = !emojiPickerOpen;
  if (emojiPickerOpen) {
    renderEmojiPicker(activeCategoryIdx);
    emojiPicker.classList.add('visible');
  } else {
    emojiPicker.classList.remove('visible');
  }
}

function closeEmojiPicker() {
  emojiPickerOpen = false;
  emojiPicker.classList.remove('visible');
}

function renderEmojiPicker(catIdx) {
  activeCategoryIdx = catIdx;

  // Category tabs
  emojiCats.innerHTML = '';
  EMOJI_CATEGORIES.forEach((cat, i) => {
    const btn = document.createElement('button');
    btn.className = 'emoji-cat-btn' + (i === catIdx ? ' active' : '');
    btn.textContent = cat.label;
    btn.addEventListener('click', (e) => { e.stopPropagation(); renderEmojiPicker(i); });
    emojiCats.appendChild(btn);
  });

  // Emoji grid
  emojiGrid.innerHTML = '';
  emojiGrid.scrollTop = 0;
  EMOJI_CATEGORIES[catIdx].emojis.forEach(emoji => {
    const btn = document.createElement('button');
    btn.className = 'emoji-btn';
    btn.textContent = emoji;
    btn.addEventListener('click', (e) => { e.stopPropagation(); insertEmoji(emoji); });
    emojiGrid.appendChild(btn);
  });
}

function insertEmoji(emoji) {
  const start = editor.selectionStart;
  const end   = editor.selectionEnd;
  editor.value = editor.value.slice(0, start) + emoji + editor.value.slice(end);
  const pos = start + emoji.length;
  editor.setSelectionRange(pos, pos);
  editor.focus();
  notes[activePageId] = editor.value;
  markSaved();
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveStorage, AUTOSAVE_DELAY);
  updateStats();
}

// ─── Clear / delete modal ────────────────────────────
function openClearModal() {
  const isLast = pages.length === 1;
  clearModal.querySelector('h3').textContent = isLast ? 'Clear this note?' : 'Delete page?';
  clearModal.querySelector('p').textContent  = isLast
    ? 'The contents of this note will be deleted. This action cannot be undone.'
    : 'This page and all its contents will be deleted. This action cannot be undone.';
  clearModal.classList.add('visible');
}

btnSettings.addEventListener('click', openClearModal);
clearCancel.addEventListener('click', () => clearModal.classList.remove('visible'));
clearConfirm.addEventListener('click', () => {
  clearModal.classList.remove('visible');
  if (pages.length === 1) {
    editor.value = '';
    saveEditorContent();
    updateStats();
    pendingExport = false;
    showToast('Note cleared.', 'warn');
  } else {
    closePage(activePageId);
    showToast('Page deleted.', 'warn');
  }
});

// ─── Add page ─────────────────────────────────────────
btnAddTab.addEventListener('click', addPage);

// ─── Toast ────────────────────────────────────────────
function showToast(msg, type = '') {
  const toast = document.createElement('div');
  toast.className  = 'toast' + (type ? ` ${type}` : '');
  toast.textContent = msg;
  toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ─── Flush to storage on any focus loss ──────────────
function flushNow() {
  clearTimeout(autosaveTimer);
  saveStorage();
  markSaved();
}

document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow(); });
window.addEventListener('blur', flushNow);
editor.addEventListener('blur', flushNow);

// ─── Flush + warn before close ───────────────────────
window.addEventListener('beforeunload', (e) => {
  flushNow();
  if (pendingExport) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Keyboard shortcut Ctrl+S → save to file
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveToFile(); }
});

// ─── Start ────────────────────────────────────────────
init();