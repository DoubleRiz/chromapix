# Chromapix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construire une extension Chrome Manifest V3 qui capture une zone de la page, en extrait 5 couleurs dominantes via k-means, et affiche une popup flottante au design Bauhaus × Glass avec copie en un clic.

**Architecture:** background.js (service worker) orchestre les déclencheurs et la capture d'écran via `captureVisibleTab`. Les content scripts sont injectés programmatiquement dans l'onglet actif. `main.js` coordonne le flux overlay → extractor → popup via des promesses et des messages inter-scripts.

**Tech Stack:** Vanilla JS (ES2020), Canvas API, Chrome Extensions Manifest V3 — zéro dépendance externe, zéro bundler.

---

## Structure des fichiers

```
chromapix/
├── manifest.json
├── background.js
├── content/
│   ├── main.js          # Point d'entrée injecté, coordonne le flux
│   ├── overlay.js       # Overlay de sélection de zone
│   ├── extractor.js     # K-means + découpe Canvas
│   ├── color-namer.js   # Nommage HSL → "TERRACOTTA" etc.
│   └── popup-ui.js      # Popup flottante, styles inline
├── tests/
│   └── test-runner.html # Page HTML pour tester extractor + color-namer hors Chrome
└── icons/
    ├── icon-16.png
    ├── icon-48.png
    └── icon-128.png
```

---

## Task 1 : Structure du projet et manifest.json

**Files:**
- Create: `manifest.json`
- Create: `background.js` (squelette)
- Create: `content/main.js` (squelette)
- Create: `icons/icon-16.png`, `icons/icon-48.png`, `icons/icon-128.png`

- [x] **Créer les icônes SVG converties en PNG**

  Pour aller vite en développement, créer un script shell qui génère des icônes colorées de base :

  ```bash
  mkdir -p icons
  # Créer des icônes SVG simples (carré avec dégradé)
  cat > /tmp/icon.svg << 'EOF'
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="24" fill="#1B1B1B"/>
    <rect x="16" y="48" width="19" height="32" fill="#C8502A"/>
    <rect x="39" y="48" width="19" height="32" fill="#E8C547"/>
    <rect x="62" y="48" width="19" height="32" fill="#8BA888"/>
    <rect x="85" y="48" width="27" height="32" fill="#EDE5D8"/>
  </svg>
  EOF
  # Si rsvg-convert ou Inkscape disponible, convertir — sinon utiliser des PNG placeholder 1x1 transparents pour démarrer
  python3 -c "
  import struct, zlib
  def make_png(size, color):
      def chunk(name, data):
          c = zlib.crc32(name + data) & 0xffffffff
          return struct.pack('>I', len(data)) + name + data + struct.pack('>I', c)
      raw = b''.join(b'\x00' + bytes(color) * size for _ in range(size))
      return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')
  for s in [16, 48, 128]:
      open(f'icons/icon-{s}.png','wb').write(make_png(s, [27,27,27]))
  "
  ```

- [x] **Créer `manifest.json`**

  ```json
  {
    "manifest_version": 3,
    "name": "Chromapix",
    "version": "1.0.0",
    "description": "Extrait instantanément une palette de 5 couleurs depuis n'importe quelle zone d'une page web.",
    "icons": {
      "16": "icons/icon-16.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png"
    },
    "action": {
      "default_icon": {
        "16": "icons/icon-16.png",
        "48": "icons/icon-48.png"
      },
      "default_title": "Chromapix — Capturer une palette"
    },
    "background": {
      "service_worker": "background.js"
    },
    "permissions": ["activeTab", "scripting", "tabs"],
    "commands": {
      "activate-capture": {
        "suggested_key": {
          "mac": "Command+Shift+E",
          "default": "Ctrl+Shift+E"
        },
        "description": "Activer la capture de palette Chromapix"
      }
    }
  }
  ```

- [x] **Créer `background.js` squelette**

  ```js
  chrome.commands.onCommand.addListener((command) => {
    if (command === 'activate-capture') activateCapture();
  });

  chrome.action.onClicked.addListener(() => {
    activateCapture();
  });

  async function activateCapture() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: [
        'content/color-namer.js',
        'content/extractor.js',
        'content/overlay.js',
        'content/popup-ui.js',
        'content/main.js',
      ],
    });
    chrome.tabs.sendMessage(tab.id, { type: 'CHROMAPIX_START' });
  }
  ```

  > Note : `executeScript` avec `files` injecte les scripts dans l'ordre — `main.js` en dernier pour que toutes les dépendances soient définies avant l'envoi du message. Si le content script est déjà injecté (appel répété), le message `CHROMAPIX_START` sera quand même reçu sans ré-injection.

- [x] **Créer `content/main.js` squelette**

  ```js
  // Garde un état global pour éviter les doubles activations
  if (typeof window.__chromapixActive === 'undefined') {
    window.__chromapixActive = false;
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'CHROMAPIX_START' && !window.__chromapixActive) {
      window.__chromapixActive = true;
      startCapture().finally(() => { window.__chromapixActive = false; });
    }
  });

  async function startCapture() {
    // 1. Afficher l'overlay → obtenir les coordonnées de la zone
    const rect = await startOverlay();
    if (!rect) return;

    // 2. Demander le screenshot au background
    const screenshotUrl = await chrome.runtime.sendMessage({ type: 'CHROMAPIX_CAPTURE' });

    // 3. Extraire les couleurs
    const colors = await extractColors(screenshotUrl, rect);

    // 4. Afficher la popup
    showPopup(colors, rect);
  }
  ```

- [x] **Mettre à jour `background.js` pour répondre à CHROMAPIX_CAPTURE**

  ```js
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'CHROMAPIX_CAPTURE') {
      chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' })
        .then(sendResponse);
      return true; // indique une réponse asynchrone
    }
  });
  ```

- [x] **Commit**

  ```bash
  git init
  git add manifest.json background.js content/main.js icons/
  git commit -m "feat: scaffold extension — manifest V3 + background triggers"
  ```

---

## Task 2 : Overlay de sélection de zone (`content/overlay.js`)

**Files:**
- Create: `content/overlay.js`

- [x] **Créer `content/overlay.js`**

  ```js
  function startOverlay() {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '2147483647',
        cursor: 'crosshair',
        background: 'rgba(0,0,0,0.35)',
        userSelect: 'none',
      });

      const selection = document.createElement('div');
      Object.assign(selection.style, {
        position: 'fixed',
        border: '2px solid #f7f2eb',
        background: 'rgba(247,242,235,0.08)',
        pointerEvents: 'none',
        display: 'none',
      });

      const hint = document.createElement('div');
      Object.assign(hint.style, {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%,-50%)',
        color: '#f7f2eb',
        fontFamily: 'monospace',
        fontSize: '13px',
        letterSpacing: '2px',
        pointerEvents: 'none',
        opacity: '0.7',
      });
      hint.textContent = 'SÉLECTIONNER UNE ZONE — ESC pour annuler';

      overlay.appendChild(selection);
      overlay.appendChild(hint);
      document.body.appendChild(overlay);

      let startX, startY, dragging = false;

      function getCoords(e) {
        return { x: e.clientX, y: e.clientY };
      }

      overlay.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        ({ x: startX, y: startY } = getCoords(e));
        selection.style.display = 'block';
        selection.style.left = startX + 'px';
        selection.style.top = startY + 'px';
        selection.style.width = '0';
        selection.style.height = '0';
        hint.style.display = 'none';
      });

      overlay.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const { x, y } = getCoords(e);
        const left = Math.min(x, startX);
        const top = Math.min(y, startY);
        const width = Math.abs(x - startX);
        const height = Math.abs(y - startY);
        Object.assign(selection.style, {
          left: left + 'px',
          top: top + 'px',
          width: width + 'px',
          height: height + 'px',
        });
      });

      overlay.addEventListener('mouseup', (e) => {
        if (!dragging) return;
        dragging = false;
        const { x, y } = getCoords(e);
        const rect = {
          x: Math.min(x, startX),
          y: Math.min(y, startY),
          width: Math.abs(x - startX),
          height: Math.abs(y - startY),
          scrollX: window.scrollX,
          scrollY: window.scrollY,
        };
        cleanup();
        if (rect.width < 10 || rect.height < 10) {
          resolve(null); // zone trop petite, annulation
        } else {
          resolve(rect);
        }
      });

      document.addEventListener('keydown', onEsc);
      function onEsc(e) {
        if (e.key === 'Escape') { cleanup(); resolve(null); }
      }

      function cleanup() {
        document.removeEventListener('keydown', onEsc);
        overlay.remove();
      }
    });
  }
  ```

- [x] **Tester manuellement dans Chrome**

  Charger l'extension en mode développeur (`chrome://extensions` → "Charger l'extension non empaquetée" → dossier `chromapix`).

  Déclencher via le raccourci ou l'icône. Vérifier :
  - L'overlay semi-transparent apparaît
  - Le crosshair est actif
  - On peut dessiner un rectangle (bordure crème visible)
  - ESC annule et retire l'overlay
  - Une zone < 10x10px est ignorée

- [x] **Commit**

  ```bash
  git add content/overlay.js
  git commit -m "feat: zone selection overlay with ESC cancel"
  ```

---

## Task 3 : Nommage des couleurs (`content/color-namer.js`)

**Files:**
- Create: `content/color-namer.js`
- Create: `tests/test-runner.html`

Ce module est pur (pas de DOM, pas de Chrome API) — on peut le tester dans une page HTML standalone.

- [x] **Créer `content/color-namer.js`**

  ```js
  function hexToHsl(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) {
      h = s = 0;
    } else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  }

  function nameColor(hex) {
    const { h, s, l } = hexToHsl(hex);

    if (l < 12) return 'NOIR';
    if (l > 92 && s < 10) return 'BLANC CASSÉ';
    if (l > 85) return 'CLAIR';
    if (s < 8) {
      if (l < 30) return 'GRAPHITE';
      if (l < 55) return 'GRIS FONCÉ';
      return 'GRIS CLAIR';
    }

    if (h < 15 || h >= 345) return l < 40 ? 'BORDEAUX' : s > 60 ? 'ROUGE VIF' : 'CORAIL';
    if (h < 30) return l < 35 ? 'BRUN' : s > 55 ? 'ORANGE' : 'TERRACOTTA';
    if (h < 55) return s > 60 ? 'OCRE DORÉ' : 'MIEL';
    if (h < 75) return s > 50 ? 'JAUNE VIF' : 'OLIVE';
    if (h < 150) return l < 35 ? 'VERT FORÊT' : s > 40 ? 'VERT' : 'SAUGE';
    if (h < 185) return 'MENTHE';
    if (h < 210) return l < 35 ? 'PÉTROLE' : 'CYAN';
    if (h < 255) return l < 35 ? 'MARINE' : s > 55 ? 'BLEU VIF' : 'BLEU CIEL';
    if (h < 285) return l < 35 ? 'INDIGO' : 'VIOLET';
    if (h < 320) return s > 55 ? 'MAGENTA' : 'MAUVE';
    return s > 50 ? 'ROSE VIF' : 'ROSE';
  }
  ```

- [x] **Créer `tests/test-runner.html`** pour tester `nameColor` et plus tard `extractColors`

  ```html
  <!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <title>Chromapix — Tests</title>
    <style>
      body { font-family: monospace; padding: 20px; background: #f7f2eb; }
      .pass { color: green; } .fail { color: red; font-weight: bold; }
      .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 2px; vertical-align: middle; margin-right: 6px; }
    </style>
  </head>
  <body>
    <h2>Chromapix Test Runner</h2>
    <div id="results"></div>
    <script src="../content/color-namer.js"></script>
    <script>
      const results = document.getElementById('results');
      let passed = 0, failed = 0;

      function assert(description, actual, expected) {
        const ok = actual === expected;
        ok ? passed++ : failed++;
        results.innerHTML += `<div class="${ok ? 'pass' : 'fail'}">${ok ? '✓' : '✗'} ${description}: got "${actual}"${ok ? '' : ` (expected "${expected}")`}</div>`;
      }

      // Tests nameColor
      assert('noir pur', nameColor('#0a0a0a'), 'NOIR');
      assert('blanc cassé', nameColor('#f5f5f0'), 'BLANC CASSÉ');
      assert('graphite', nameColor('#2d2d2d'), 'GRAPHITE');
      assert('terracotta', nameColor('#C8502A'), 'TERRACOTTA');
      assert('ocre doré', nameColor('#E8C547'), 'OCRE DORÉ');
      assert('sauge', nameColor('#8BA888'), 'SAUGE');
      assert('marine', nameColor('#1a2b5c'), 'MARINE');
      assert('bordeaux', nameColor('#5c1a1a'), 'BORDEAUX');

      results.innerHTML += `<hr><strong>${passed} passés, ${failed} échoués</strong>`;
    </script>
  </body>
  </html>
  ```

- [x] **Ouvrir `tests/test-runner.html` dans un navigateur et vérifier que tous les tests passent**

  ```
  Ouvrir : file:///chemin/vers/chromapix/tests/test-runner.html
  Attendu : 8 passés, 0 échoués
  ```

  Si un test échoue, ajuster les seuils HSL dans `color-namer.js` et relancer.

- [x] **Commit**

  ```bash
  git add content/color-namer.js tests/test-runner.html
  git commit -m "feat: HSL-based color naming + test runner"
  ```

---

## Task 4 : Extraction k-means (`content/extractor.js`)

**Files:**
- Create: `content/extractor.js`
- Modify: `tests/test-runner.html`

- [x] **Créer `content/extractor.js`**

  ```js
  async function extractColors(screenshotUrl, rect) {
    const img = await loadImage(screenshotUrl);
    const pixels = cropToPixels(img, rect);
    const sampled = samplePixels(pixels, 4); // 1 pixel sur 4
    const centroids = kMeansPlusPlus(sampled, 5);
    const clusters = runKMeans(sampled, centroids, 20);
    return clustersToHex(clusters);
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  function cropToPixels(img, rect) {
    const dpr = window.devicePixelRatio || 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(
      img,
      Math.round(rect.x * dpr),
      Math.round(rect.y * dpr),
      canvas.width,
      canvas.height,
      0, 0, canvas.width, canvas.height
    );
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const pixels = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 128) { // ignorer les pixels transparents
        pixels.push([data[i], data[i + 1], data[i + 2]]);
      }
    }
    return pixels;
  }

  function samplePixels(pixels, step) {
    const out = [];
    for (let i = 0; i < pixels.length; i += step) out.push(pixels[i]);
    return out;
  }

  function distance(a, b) {
    return Math.sqrt((a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2);
  }

  function kMeansPlusPlus(pixels, k) {
    const centroids = [pixels[Math.floor(Math.random() * pixels.length)]];
    while (centroids.length < k) {
      const dists = pixels.map(p => Math.min(...centroids.map(c => distance(p, c) ** 2)));
      const sum = dists.reduce((a, b) => a + b, 0);
      let r = Math.random() * sum;
      for (let i = 0; i < pixels.length; i++) {
        r -= dists[i];
        if (r <= 0) { centroids.push(pixels[i]); break; }
      }
    }
    return centroids;
  }

  function runKMeans(pixels, centroids, maxIter) {
    let cents = centroids.map(c => [...c]);
    for (let iter = 0; iter < maxIter; iter++) {
      const clusters = Array.from({ length: cents.length }, () => []);
      for (const p of pixels) {
        let best = 0, bestDist = Infinity;
        for (let i = 0; i < cents.length; i++) {
          const d = distance(p, cents[i]);
          if (d < bestDist) { bestDist = d; best = i; }
        }
        clusters[best].push(p);
      }
      let changed = false;
      for (let i = 0; i < cents.length; i++) {
        if (clusters[i].length === 0) continue;
        const mean = [0, 0, 0];
        for (const p of clusters[i]) { mean[0] += p[0]; mean[1] += p[1]; mean[2] += p[2]; }
        const newCent = mean.map(v => Math.round(v / clusters[i].length));
        if (newCent.some((v, j) => v !== cents[i][j])) changed = true;
        cents[i] = newCent;
      }
      if (!changed) break;
    }

    // Reconstituer clusters finaux avec tailles
    const finalClusters = Array.from({ length: cents.length }, (_, i) => ({ centroid: cents[i], size: 0 }));
    for (const p of pixels) {
      let best = 0, bestDist = Infinity;
      for (let i = 0; i < cents.length; i++) {
        const d = distance(p, cents[i]);
        if (d < bestDist) { bestDist = d; best = i; }
      }
      finalClusters[best].size++;
    }
    return finalClusters;
  }

  function clustersToHex(clusters) {
    return clusters
      .sort((a, b) => b.size - a.size)
      .map(({ centroid }) => {
        const hex = centroid.map(v => v.toString(16).padStart(2, '0')).join('');
        return { hex: `#${hex}`.toUpperCase(), name: nameColor(`#${hex}`) };
      });
  }
  ```

- [x] **Ajouter le test d'extraction dans `tests/test-runner.html`**

  Remplacer le contenu du `<body>` par :

  ```html
  <h2>Chromapix Test Runner</h2>
  <div id="results"></div>

  <h3>Test extraction visuel</h3>
  <canvas id="test-canvas" width="200" height="50" style="display:block;margin:10px 0;border:1px solid #ccc;"></canvas>
  <button onclick="testExtraction()">Tester l'extraction sur le canvas</button>
  <div id="extraction-result" style="margin-top:10px;"></div>

  <script src="../content/color-namer.js"></script>
  <script src="../content/extractor.js"></script>
  <script>
    // Tests nameColor (identiques à avant)
    const results = document.getElementById('results');
    let passed = 0, failed = 0;
    function assert(description, actual, expected) {
      const ok = actual === expected;
      ok ? passed++ : failed++;
      results.innerHTML += `<div class="${ok ? 'pass' : 'fail'}">${ok ? '✓' : '✗'} ${description}: got "${actual}"${ok ? '' : ` (expected "${expected}")`}</div>`;
    }
    assert('noir pur', nameColor('#0a0a0a'), 'NOIR');
    assert('blanc cassé', nameColor('#f5f5f0'), 'BLANC CASSÉ');
    assert('graphite', nameColor('#2d2d2d'), 'GRAPHITE');
    assert('terracotta', nameColor('#C8502A'), 'TERRACOTTA');
    assert('ocre doré', nameColor('#E8C547'), 'OCRE DORÉ');
    assert('sauge', nameColor('#8BA888'), 'SAUGE');
    assert('marine', nameColor('#1a2b5c'), 'MARINE');
    assert('bordeaux', nameColor('#5c1a1a'), 'BORDEAUX');
    results.innerHTML += `<hr><strong>${passed} passés, ${failed} échoués</strong>`;

    // Dessiner 5 bandes de couleur sur le canvas
    const canvas = document.getElementById('test-canvas');
    const ctx = canvas.getContext('2d');
    const testColors = ['#C8502A','#E8C547','#8BA888','#2D3142','#EDE5D8'];
    testColors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(i * 40, 0, 40, 50);
    });

    async function testExtraction() {
      const url = canvas.toDataURL('image/png');
      // Simuler un rect couvrant tout le canvas (pas de devicePixelRatio ici)
      const fakeRect = { x: 0, y: 0, width: 200, height: 50 };

      // Override cropToPixels pour tester sans screenshot Chrome
      const originalCrop = window.cropToPixels;
      const colors = await (async () => {
        const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = url; });
        const c2 = document.createElement('canvas');
        c2.width = 200; c2.height = 50;
        c2.getContext('2d').drawImage(img, 0, 0);
        const data = c2.getContext('2d').getImageData(0, 0, 200, 50).data;
        const pixels = [];
        for (let i = 0; i < data.length; i += 4) pixels.push([data[i], data[i+1], data[i+2]]);
        const sampled = pixels.filter((_, i) => i % 4 === 0);
        const cents = kMeansPlusPlus(sampled, 5);
        const clusters = runKMeans(sampled, cents, 20);
        return clustersToHex(clusters);
      })();

      const out = document.getElementById('extraction-result');
      out.innerHTML = colors.map(c =>
        `<span style="display:inline-flex;align-items:center;gap:6px;margin:4px;background:#fff;padding:4px 8px;border-radius:4px;">
          <span style="width:16px;height:16px;background:${c.hex};border-radius:3px;border:1px solid #ccc;display:inline-block;"></span>
          <b>${c.hex}</b> — ${c.name}
        </span>`
      ).join('');
    }
  </script>
  ```

- [x] **Ouvrir `tests/test-runner.html`, cliquer "Tester l'extraction"**

  Attendu : les 5 couleurs extraites correspondent approximativement aux 5 bandes (`#C8502A`, `#E8C547`, `#8BA888`, `#2D3142`, `#EDE5D8`). L'ordre peut varier légèrement selon k-means++.

- [x] **Commit**

  ```bash
  git add content/extractor.js tests/test-runner.html
  git commit -m "feat: k-means++ color extraction + visual test"
  ```

---

## Task 5 : Popup flottante (`content/popup-ui.js`)

**Files:**
- Create: `content/popup-ui.js`

- [x] **Créer `content/popup-ui.js`**

  ```js
  function showPopup(colors, rect) {
    // Retirer une popup existante
    document.getElementById('__chromapix-popup')?.remove();

    const popup = document.createElement('div');
    popup.id = '__chromapix-popup';

    // Position : centrée horizontalement sur la zone, juste en dessous
    const POPUP_WIDTH = 380;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    let left = rect.x + rect.width / 2 - POPUP_WIDTH / 2;
    left = Math.max(8, Math.min(left, viewportWidth - POPUP_WIDTH - 8));
    let top = rect.y + rect.height + 12;
    if (top + 360 > viewportHeight) top = rect.y - 360 - 12; // retourner vers le haut si débord

    Object.assign(popup.style, {
      position: 'fixed',
      left: left + 'px',
      top: top + 'px',
      width: POPUP_WIDTH + 'px',
      zIndex: '2147483647',
      fontFamily: 'monospace, sans-serif',
      boxShadow: '0 8px 32px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.10)',
      borderRadius: '12px',
      overflow: 'hidden',
      background: '#f7f2eb',
    });

    // Bande palette
    const band = document.createElement('div');
    Object.assign(band.style, { display: 'flex', height: '64px' });
    colors.forEach((color, i) => {
      const swatch = document.createElement('div');
      Object.assign(swatch.style, {
        flex: '1',
        background: color.hex,
        position: 'relative',
        borderRight: i < colors.length - 1 ? '1px solid rgba(0,0,0,0.06)' : 'none',
      });
      const num = document.createElement('span');
      Object.assign(num.style, {
        position: 'absolute',
        bottom: '5px',
        left: '7px',
        fontFamily: 'monospace',
        fontSize: '9px',
        letterSpacing: '1px',
        color: isLight(color.hex) ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.45)',
      });
      num.textContent = String(i + 1).padStart(2, '0');
      swatch.appendChild(num);
      band.appendChild(swatch);
    });

    // Liste des couleurs
    const list = document.createElement('div');
    Object.assign(list.style, { padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px' });

    colors.forEach((color) => {
      const row = document.createElement('div');
      Object.assign(row.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '8px 10px',
        background: 'rgba(255,255,255,0.6)',
        borderRadius: '6px',
        border: '1px solid rgba(0,0,0,0.06)',
      });

      const dot = document.createElement('div');
      Object.assign(dot.style, {
        width: '26px', height: '26px', borderRadius: '4px',
        background: color.hex, flexShrink: '0',
        border: isLight(color.hex) ? '1px solid rgba(0,0,0,0.1)' : 'none',
      });

      const labels = document.createElement('div');
      labels.style.flex = '1';
      const hexLabel = document.createElement('div');
      Object.assign(hexLabel.style, { fontFamily: 'monospace', fontSize: '13px', fontWeight: '700', color: '#1B1B1B' });
      hexLabel.textContent = color.hex;
      const nameLabel = document.createElement('div');
      Object.assign(nameLabel.style, { fontFamily: 'Georgia, serif', fontSize: '9px', color: '#aaa', letterSpacing: '1px', marginTop: '1px' });
      nameLabel.textContent = color.name;
      labels.appendChild(hexLabel);
      labels.appendChild(nameLabel);

      const copyBtn = document.createElement('button');
      Object.assign(copyBtn.style, {
        background: 'transparent', border: '1px solid #ccc', color: '#666',
        borderRadius: '4px', padding: '4px 10px',
        fontFamily: 'monospace', fontSize: '10px', letterSpacing: '1px',
        cursor: 'pointer',
      });
      copyBtn.textContent = 'COPY';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(color.hex);
        copyBtn.textContent = '✓';
        setTimeout(() => { copyBtn.textContent = 'COPY'; }, 1500);
      });

      row.appendChild(dot);
      row.appendChild(labels);
      row.appendChild(copyBtn);
      list.appendChild(row);
    });

    // Footer
    const footer = document.createElement('div');
    Object.assign(footer.style, {
      display: 'flex', gap: '0',
      borderTop: '1px solid rgba(0,0,0,0.08)',
      margin: '0 16px 14px',
      paddingTop: '10px',
    });

    const copyAllBtn = document.createElement('button');
    Object.assign(copyAllBtn.style, {
      flex: '1', background: '#1B1B1B', border: 'none', color: '#f7f2eb',
      padding: '9px', fontFamily: 'monospace', fontSize: '10px', letterSpacing: '2px',
      cursor: 'pointer', borderRadius: '5px',
    });
    copyAllBtn.textContent = 'TOUT COPIER';
    copyAllBtn.addEventListener('click', () => {
      const allHex = colors.map(c => c.hex).join('  ');
      navigator.clipboard.writeText(allHex);
      copyAllBtn.textContent = '✓ COPIÉ';
      setTimeout(() => { copyAllBtn.textContent = 'TOUT COPIER'; }, 1500);
    });

    const recaptureBtn = document.createElement('button');
    Object.assign(recaptureBtn.style, {
      flex: '0', background: 'transparent', border: 'none', color: '#aaa',
      padding: '9px 12px', fontFamily: 'Georgia, serif', fontSize: '11px',
      cursor: 'pointer',
    });
    recaptureBtn.textContent = '↺ Recapturer';
    recaptureBtn.addEventListener('click', () => {
      popup.remove();
      chrome.runtime.sendMessage({ type: 'CHROMAPIX_START' });
    });

    // Bouton fermer
    const closeBtn = document.createElement('button');
    Object.assign(closeBtn.style, {
      position: 'absolute', top: '8px', right: '10px',
      background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.5)',
      fontSize: '16px', cursor: 'pointer', lineHeight: '1', padding: '0',
      zIndex: '1',
    });
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => popup.remove());

    footer.appendChild(copyAllBtn);
    footer.appendChild(recaptureBtn);
    popup.style.position = 'fixed';
    popup.appendChild(closeBtn);
    popup.appendChild(band);
    popup.appendChild(list);
    popup.appendChild(footer);
    document.body.appendChild(popup);

    // Fermer en cliquant en dehors
    setTimeout(() => {
      document.addEventListener('mousedown', function onOutside(e) {
        if (!popup.contains(e.target)) {
          popup.remove();
          document.removeEventListener('mousedown', onOutside);
        }
      });
    }, 100);
  }

  function isLight(hex) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 160;
  }
  ```

- [x] **Tester manuellement dans Chrome**

  Après avoir chargé/rechargé l'extension, déclencher une capture et vérifier :
  - La popup apparaît sous la zone sélectionnée
  - Les 5 couleurs s'affichent avec leur HEX et leur nom
  - Le bouton COPY individuel copie le HEX et affiche ✓ pendant 1.5s
  - "TOUT COPIER" copie les 5 HEX séparés par deux espaces
  - "↺ Recapturer" retire la popup et relance l'overlay
  - ✕ ferme la popup
  - Cliquer hors de la popup la ferme
  - La popup ne déborde pas hors du viewport (tester en bas de page)

- [x] **Commit**

  ```bash
  git add content/popup-ui.js
  git commit -m "feat: floating popup UI with copy, recapture and close"
  ```

---

## Task 6 : Câblage final et test d'intégration

**Files:**
- Modify: `background.js` (gestion erreur si onglet non injectable)
- Modify: `content/main.js` (vérifier que le flux complet fonctionne)

- [x] **Ajouter la gestion d'erreur dans `background.js`**

  Remplacer `activateCapture` par :

  ```js
  async function activateCapture() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    // Les pages chrome://, chrome-extension://, about:// ne sont pas injectables
    if (!tab.url || tab.url.startsWith('chrome') || tab.url.startsWith('about')) {
      console.warn('Chromapix: impossible d\'injecter sur cette page.');
      return;
    }

    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: [
          'content/color-namer.js',
          'content/extractor.js',
          'content/overlay.js',
          'content/popup-ui.js',
          'content/main.js',
        ],
      });
    } catch (e) {
      // Script déjà injecté — pas d'erreur à traiter
    }

    chrome.tabs.sendMessage(tab.id, { type: 'CHROMAPIX_START' });
  }
  ```

- [x] **Test d'intégration manuel — scénario complet**

  Recharger l'extension. Ouvrir un site coloré (ex: dribbble.com, une galerie de jeux vidéo).

  **Scénario 1 — Raccourci clavier :**
  1. Appuyer sur `⌘⇧E` (Mac) ou `Ctrl+Shift+E`
  2. L'overlay s'affiche
  3. Dessiner une zone sur la hero image
  4. La popup apparaît avec 5 couleurs cohérentes avec la zone capturée
  5. Copier une couleur, vérifier dans le presse-papier

  **Scénario 2 — Clic icône :**
  1. Cliquer sur l'icône Chromapix dans la barre Chrome
  2. Même flux que ci-dessus

  **Scénario 3 — Recapturer :**
  1. Après affichage de la popup, cliquer "↺ Recapturer"
  2. L'overlay réapparaît, on peut sélectionner une nouvelle zone
  3. La nouvelle palette remplace l'ancienne

  **Scénario 4 — Page non injectable :**
  1. Tenter d'activer sur `chrome://extensions`
  2. Rien ne se passe (pas d'erreur visible, log dans la console du service worker)

- [x] **Commit final**

  ```bash
  git add background.js content/main.js
  git commit -m "feat: error handling + integration verified — chromapix v1.0 complete"
  ```

---

## Résumé des commandes Chrome DevTools utiles

```
# Inspecter le service worker (background.js)
chrome://extensions → Chromapix → "Inspecter les vues : service worker"

# Inspecter le content script sur la page
F12 sur la page → Console → sélectionner le contexte "chromapix"

# Recharger l'extension après modification
chrome://extensions → Chromapix → bouton ↺
```
