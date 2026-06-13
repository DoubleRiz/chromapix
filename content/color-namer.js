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
  if (l > 92 && s < 25) return 'BLANC CASSÉ';
  if (l > 85) return 'CLAIR';
  if (s < 8) {
    if (l < 30) return 'GRAPHITE';
    if (l < 55) return 'GRIS FONCÉ';
    return 'GRIS CLAIR';
  }

  if (h < 15 || h >= 345) return l < 40 ? 'BORDEAUX' : s > 60 && l < 45 ? 'ROUGE VIF' : h < 15 && l >= 40 ? 'TERRACOTTA' : 'CORAIL';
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
