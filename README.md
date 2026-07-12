# 🎨 Chromapix

Extension Chrome (Manifest V3) qui extrait une palette de 5 couleurs — nommées en français — depuis n'importe quelle zone sélectionnée d'une page web.

## 🎯 Le problème

Récupérer les couleurs d'un site pour s'en inspirer demande normalement des allers-retours entre pipette, captures d'écran et outils externes. Chromapix fait tout en un geste, directement dans le navigateur, sur la zone exacte qui vous intéresse.

## ▶️ Installation

1. Ouvrir `chrome://extensions/`
2. Activer le **mode développeur**
3. Cliquer sur **"Charger l'extension non empaquetée"** → sélectionner ce dossier

Après toute modification du code, cliquer sur le bouton de rafraîchissement de la carte d'extension. Aucun rechargement n'est nécessaire pour les content scripts, réinjectés à chaque activation.

## 🖱️ Utilisation

- Cliquer sur l'icône de la barre d'outils, ou utiliser le raccourci `Cmd+Shift+E`
- Dessiner un rectangle de sélection sur la page
- La palette de 5 couleurs dominantes s'affiche dans un popup flottant, prête à copier

## 🏗️ Architecture

```
background.js
  └─ injecte les content scripts (premier appel) ou envoie CHROMAPIX_RETRIGGER (appels suivants)
       └─ main.js orchestre :
            1. overlay.js   → l'utilisateur dessine une sélection → {x, y, width, height}
            2. background.js → captureVisibleTab() → PNG en data URL
            3. extractor.js → k-means++ sur les pixels croppés → [{hex, name}]
            4. popup-ui.js  → affiche le popup flottant de palette
```

**Contraintes de conception clés :**
- Les content scripts sont injectés dynamiquement (pas déclarés dans le manifest) via `chrome.scripting.executeScript`, pour fonctionner sur n'importe quelle page sans permissions larges
- `window.__chromapixActive` évite la double activation
- `captureVisibleTab` doit être appelé depuis le service worker (pas les content scripts) ; `main.js` envoie un message `CHROMAPIX_CAPTURE` et attend la réponse
- Le device pixel ratio est pris en compte dans `extractor.js` pour un résultat correct sur écrans Retina/HiDPI

**Ordre de chargement des content scripts** (défini dans `background.js`) :
1. `color-namer.js` — fonction pure `nameColor(hex)` → nom de couleur en français
2. `extractor.js` — `extractColors(screenshotUrl, rect)` → palette k-means
3. `overlay.js` — `startOverlay()` → UI de sélection
4. `popup-ui.js` — `showPopup(colors, rect)` → UI flottante de résultat
5. `main.js` — orchestre l'ensemble, s'auto-démarre à l'injection

## ✨ Fonctionnalités

- Sélection libre par overlay rectangulaire, sur n'importe quelle page
- Extraction k-means++ des 5 couleurs dominantes sur les pixels réels de la capture
- Noms de couleurs en français
- Popup de résultat flottant, prêt à copier
- Compatibilité HiDPI (gestion du device pixel ratio)

## 🧪 Tests

Ouvrir `tests/test-runner.html` directement dans un navigateur (`file://` fonctionne). La page exécute les assertions unitaires de `color-namer.js` au chargement, et propose un bouton pour tester visuellement l'extracteur k-means sur un canvas.

Pas de runner CLI, pas de `package.json`, pas de npm.

## 🛠️ Stack technique

JavaScript pur, sans build ni dépendances — Chrome Extension Manifest V3.
