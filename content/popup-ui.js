function showPopup(colors, rect) {
  document.getElementById('__chromapix-popup')?.remove();

  const popup = document.createElement('div');
  popup.id = '__chromapix-popup';

  const POPUP_WIDTH = 380;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let left = rect.x + rect.width / 2 - POPUP_WIDTH / 2;
  left = Math.max(8, Math.min(left, viewportWidth - POPUP_WIDTH - 8));
  let top = rect.y + rect.height + 12;
  if (top + 360 > viewportHeight) top = rect.y - 360 - 12;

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
    border: '1px solid rgba(0,0,0,0.13)',
  });

  // Bande palette (aussi poignée de déplacement)
  const band = document.createElement('div');
  Object.assign(band.style, { display: 'flex', height: '64px', cursor: 'grab' });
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
    display: 'flex',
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
    if (window.__chromapixTrigger) window.__chromapixTrigger();
  });

  // Bouton fermer
  const closeBtn = document.createElement('button');
  Object.assign(closeBtn.style, {
    position: 'absolute', top: '8px', right: '8px',
    background: 'rgba(0,0,0,0.28)', border: 'none', color: '#fff',
    width: '22px', height: '22px', borderRadius: '50%',
    fontSize: '12px', cursor: 'pointer', lineHeight: '1', padding: '0',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: '1',
  });
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => popup.remove());

  footer.appendChild(copyAllBtn);
  footer.appendChild(recaptureBtn);
  popup.appendChild(closeBtn);
  popup.appendChild(band);
  popup.appendChild(list);
  popup.appendChild(footer);
  document.body.appendChild(popup);

  // Drag depuis la bande palette
  let dragging = false;
  let dragOffsetX = 0, dragOffsetY = 0;
  band.addEventListener('mousedown', (e) => {
    if (e.target === closeBtn) return;
    dragging = true;
    dragOffsetX = e.clientX - popup.getBoundingClientRect().left;
    dragOffsetY = e.clientY - popup.getBoundingClientRect().top;
    band.style.cursor = 'grabbing';
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    popup.style.left = (e.clientX - dragOffsetX) + 'px';
    popup.style.top  = (e.clientY - dragOffsetY) + 'px';
  });
  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    band.style.cursor = 'grab';
  });

  // Fermer en cliquant en dehors (ignoré pendant un drag)
  setTimeout(() => {
    document.addEventListener('mousedown', function onOutside(e) {
      if (dragging) return;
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
