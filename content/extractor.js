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
    if (data[i + 3] > 128) {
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
