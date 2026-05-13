# CLAUDE.md — QuickNotes Sidebar

## Что это

Chrome-расширение на Manifest V3. Боковая панель (`sidePanel` API) с блокнотом. Нет сборщика, нет фреймворков — чистый JS + HTML/CSS.

## Архитектура

### Файлы

- **`manifest.json`** — Manifest V3; разрешения: `storage`, `tabs`, `sidePanel`
- **`background.js`** — service worker; открывает панель на уровне окна (`windowId`), шлёт сообщения `TAB_CHANGED` / `TAB_UPDATED` в сайдбар при смене вкладки
- **`sidebar.html`** — вся верстка и CSS-переменные темы (тема одна, встроена прямо в `<style>`)
- **`sidebar.js`** — вся логика; нет модулей, один файл

### Изоляция рабочих пространств

Каждое окно браузера получает свой `workspaceId`, который хранится в `chrome.storage.local` в словаре `qn_ws_map: { windowId → workspaceId }`. Ключи хранилища для заметок строятся как:

```
qn_notes_{workspaceId}
qn_pages_{workspaceId}
qn_active_{workspaceId}
```

Логика живёт в `initWorkspace()` и `touchAndCleanWorkspaces()`.

**Session restore (восстановление сессии браузера):** при перезапуске Chrome с восстановлением вкладок окно получает новый `windowId`, поэтому старая запись в `qn_ws_map` становится «осиротевшей» — заметки в хранилище есть, но к ним нет пути. `initWorkspace()` при запуске запрашивает все открытые окна (`chrome.windows.getAll`) и ищет записи в `qn_ws_map`, чьи `windowId` больше не существуют. Наиболее свежая такая запись (по `qn_ws_index`) отдаётся новому окну вместо создания пустого workspace.

### Хранение данных

```
notes  = { pageId: 'string content' }   // chrome.storage.local
pages  = [{ id, title }]                // порядок вкладок
active = pageId                         // активная страница
```

Автосохранение: обновление `notes[activePageId]` происходит **немедленно** в памяти при каждом вводе, запись в `chrome.storage` — через 100 мс debounce (`AUTOSAVE_DELAY`). Дополнительный flush происходит при `blur`, `visibilitychange` и `beforeunload`.

### Миграция

При загрузке `loadStorage()` проверяет, не лежат ли в `notes[pageId]` объекты старого формата (`{ 'global': '...', 'tab_XXX': '...' }`), и мигрирует их к плоской строке.

## Ключевые функции sidebar.js

| Функция | Что делает |
|---|---|
| `init()` | Точка входа: резолвит workspaceId, грузит данные, подписывается на сообщения |
| `initWorkspace()` | Создаёт или читает workspaceId для текущего окна |
| `touchAndCleanWorkspaces()` | Обновляет timestamp активности; удаляет данные рабочих пространств старше 14 дней |
| `renderPageTabs()` | Перерисовывает вкладки заметок; встроено inline-переименование через `contentEditable` |
| `applyFormat(action)` | Вставляет Markdown-разметку в позицию курсора или вокруг выделения |
| `renderMarkdown(raw)` | Самописный Markdown → HTML; поддерживает h1/h2, bold/italic/strike, code/pre, ul, hr, timestamps |
| `saveToFile()` | Создаёт Blob и скачивает `.txt`; имя файла = slugified title страницы |
| `loadFileAsPage(title, content)` | Создаёт новую страницу заметки из содержимого файла |

## Темизация

CSS-переменные в `:root` (sidebar.html:10–26). Акцентный цвет: `#c8f53e` (лаймовый). Шрифты: `Syne` (UI), `JetBrains Mono` (редактор). Тема одна, переключения нет.

## Что важно знать при изменениях

- **Нет сборки** — файлы подключаются напрямую; `sidebar.js` грузится через `<script src>` в конце `sidebar.html`
- **DOM-ссылки** — все `getElementById` собраны в блоке «DOM refs» в начале `sidebar.js` (строки 28–54); добавляй новые туда же
- **Сообщения background ↔ sidebar** — только для обновления заголовка вкладки; заметки от смены вкладки не зависят
- **`pendingExport`** — флаг, предупреждающий пользователя при закрытии если есть несохранённые в файл изменения
- **`workspaceId` undefined до `init()`** — все обращения к storage должны быть после `await initWorkspace()`

## Разрешения

- `storage` — `chrome.storage.local` для заметок
- `tabs` — чтение заголовка активной вкладки
- `sidePanel` — Side Panel API
