# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Chromapix is a Chrome extension (Manifest V3) that extracts a 5-color palette from any user-selected region of a web page. No build step — it's plain JavaScript loaded directly into the browser.

## Loading the extension

1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" → select this directory

After any code change, click the refresh button on the extension card. No reload needed for content scripts — they're re-injected on each activation.

## Running tests

Open `tests/test-runner.html` directly in a browser (file:// is fine). The page runs `color-namer.js` unit assertions on load and provides a manual button to test the k-means extractor visually against a canvas.

There is no CLI test runner, no `package.json`, no npm.

## Architecture

Activation flow (triggered by toolbar click or `Cmd+Shift+E`):

```
background.js
  └─ injects content scripts (first call) or sends CHROMAPIX_RETRIGGER (subsequent calls)
       └─ main.js orchestrates:
            1. overlay.js   → user draws a selection rect → returns {x, y, width, height}
            2. background.js → captureVisibleTab() → PNG data URL
            3. extractor.js → k-means++ on cropped pixels → [{hex, name}]
            4. popup-ui.js  → renders the floating palette popup
```

**Key design constraints:**
- Content scripts are injected dynamically (not declared in manifest) — `chrome.scripting.executeScript` is used so the extension works on any page without broad host permissions.
- `window.__chromapixActive` guards against double-activation when scripts are already injected.
- `captureVisibleTab` must be called from the background service worker (not content scripts), so `main.js` sends a `CHROMAPIX_CAPTURE` message and awaits the response.
- DPR (device pixel ratio) is applied in `extractor.js` when cropping the screenshot canvas, so retina/HiDPI screens work correctly.

**Content script load order matters** (defined in `background.js`):
1. `color-namer.js` — pure function `nameColor(hex)` → French color name
2. `extractor.js` — `extractColors(screenshotUrl, rect)` → k-means palette
3. `overlay.js` — `startOverlay()` → selection UI
4. `popup-ui.js` — `showPopup(colors, rect)` → floating result UI
5. `main.js` — wires them together, auto-starts on injection
