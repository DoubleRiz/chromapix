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
        resolve(null);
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
