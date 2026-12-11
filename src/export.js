export function clampZoom(value) {
  return Math.min(8, Math.max(0.25, value));
}

// Bound canvas allocation even for very wide architecture/sequence diagrams.
export function pngSize(width, height, pixelRatio = 2) {
  if (![width, height, pixelRatio].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error('Invalid diagram dimensions');
  }
  const scale = Math.min(pixelRatio, 8192 / width, 8192 / height, Math.sqrt(16_000_000 / (width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

export function saveBlob(blob, extension, owner) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `mermaid-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
  owner.append(anchor);
  anchor.click();
  anchor.remove();
  // Safari may consume the URL after the click task. The timer owns no UI state.
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function svgDocument(svg) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') throw new Error('Invalid SVG');
  const root = doc.documentElement;
  root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const values = (root.getAttribute('viewBox') || '').trim().split(/[ ,]+/).map(Number);
  const width = values.length === 4 ? values[2] : Number.parseFloat(root.getAttribute('width'));
  const height = values.length === 4 ? values[3] : Number.parseFloat(root.getAttribute('height'));
  pngSize(width, height);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  // Standalone image sizing must not inherit Mermaid's responsive max-width.
  root.style.maxWidth = 'none';
  return { text: new XMLSerializer().serializeToString(root), width, height };
}

export async function pngBlob(svg) {
  const { text, width, height } = svgDocument(svg);
  const size = pngSize(width, height);
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    const loaded = new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('SVG image could not be decoded'));
    });
    image.src = url;
    await loaded;
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    context.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}
