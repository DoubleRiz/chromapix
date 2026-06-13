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
