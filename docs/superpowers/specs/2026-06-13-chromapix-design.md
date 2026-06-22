# Chromapix — Spec Design

## Vue d'ensemble

Extension Chrome qui extrait instantanément une palette de 5 couleurs dominantes depuis une zone sélectionnée à l'écran, et affiche les codes HEX dans une popup flottante copiable en un clic.

**Objectif :** accélérer la phase de design en récupérant directement des palettes harmonieuses depuis n'importe quelle page web, exploitables immédiatement en code.

---

## Flux utilisateur

1. L'utilisateur déclenche l'extension via **raccourci clavier** (`⌘⇧E` sur Mac, configurable) **ou** en **cliquant sur l'icône** dans la barre Chrome.
2. Un overlay semi-transparent se superpose à la page active.
3. L'utilisateur dessine un rectangle sur la zone qui l'intéresse (style outil capture macOS).
4. L'overlay disparaît, l'extraction démarre.
5. La popup flottante apparaît avec les 5 couleurs dominantes et leurs codes HEX.
6. L'utilisateur copie une couleur (bouton `COPY` individuel) ou toutes (`TOUT COPIER`).
7. Un bouton `↺ Recapturer` permet de relancer une nouvelle sélection sans fermer la popup.

---

## Architecture

```
chromapix/
├── manifest.json          # Manifest V3
├── background.js          # Écoute raccourci + clic icône → injecte content script
├── content/
│   ├── overlay.js         # Overlay de sélection de zone (drag rectangle)
│   ├── extractor.js       # Capture via captureVisibleTab + k-means sur Canvas
│   └── popup-ui.js        # Popup flottante (création DOM + styles inline)
└── icons/
    └── icon-*.png
```

### Responsabilités

**`background.js`**
- Écoute `chrome.commands` (raccourci clavier) et `chrome.action.onClicked` (clic icône)
- Injecte les content scripts dans l'onglet actif via `chrome.scripting.executeScript`
- Appelle `chrome.tabs.captureVisibleTab` et transmet le screenshot au content script

**`overlay.js`**
- Injecte un `<div>` plein écran semi-transparent sur la page
- Gère le drag de l'utilisateur pour définir le rectangle de sélection
- Envoie les coordonnées de la zone à `extractor.js`
- Se retire du DOM après confirmation de la zone

**`extractor.js`**
- Reçoit le screenshot (data URL) et les coordonnées de la zone
- Découpe la région via Canvas API
- Exécute k-means (k=5) sur les pixels pour extraire les 5 couleurs dominantes
- Retourne un tableau de 5 valeurs HEX triées par fréquence décroissante

**`popup-ui.js`**
- Crée une popup flottante positionnée au bas de la zone capturée
- Affiche la bande palette pleine largeur + liste des 5 couleurs
- Gère les interactions : copie individuelle, copie globale, recapture, fermeture

---

## Design visuel

**Direction :** Bauhaus × Glass — chaud, éditorial, fond clair.

| Élément | Valeur |
|---|---|
| Fond popup | `#f7f2eb` (crème chaud) |
| Bande palette | Pleine largeur, hauteur 64px, numéros en superposition |
| Typographie HEX | Monospace, 13px, gras |
| Typographie nom couleur | Georgia serif, 9px, letterspacing 1px, gris clair |
| Cards couleur | Fond `rgba(255,255,255,0.6)`, border subtile, border-radius 6px |
| Bouton COPY | Transparent, border `#ccc`, monospace 10px |
| Bouton TOUT COPIER | Fond `#1B1B1B`, texte crème, monospace letterspacing 2px |
| Largeur popup | 380px |
| Position | Flottante, centrée sous la zone capturée, z-index élevé |

**Nommage automatique des couleurs :** chaque couleur reçoit un nom lisible généré localement à partir de sa teinte HSL (ex : "TERRACOTTA", "OCRE DORÉ", "SAUGE") — pas d'appel API externe.

---

## Permissions Manifest V3

```json
{
  "permissions": ["activeTab", "scripting", "tabs"],
  "commands": {
    "_execute_action": {},
    "activate-capture": {
      "suggested_key": { "mac": "Command+Shift+E", "default": "Ctrl+Shift+E" },
      "description": "Activer la capture de palette"
    }
  }
}
```

---

## Algorithme d'extraction (k-means)

- Sous-échantillonnage des pixels (1 pixel sur 4) pour la performance
- Initialisation des centroids par k-means++ pour éviter les mauvais clusters
- Maximum 20 itérations
- Résultat trié par taille de cluster décroissante (couleur la plus présente en premier)
- Exclusion optionnelle des couleurs quasi-blanches et quasi-noires si elles représentent > 80% des pixels (évite les palettes inintéressantes sur fonds unis)

---

## Hors scope (v1)

- Export multi-format (RGB, CSS variables, Tailwind config) — prévu v2
- Verrouillage / modification fine des teintes
- Historique des palettes
- Mode app desktop
- Support Firefox / Safari
