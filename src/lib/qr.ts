import QRCode from 'qrcode';
import {getQrPreset, QR_DOWNLOAD_SIZES, type QrDownloadSize} from './qr-prefs.js';

export interface GenerateQrOptions {
  preset?: string;
  customDark?: string;
  transparent?: boolean;
  withLogo?: boolean;
  withFrame?: boolean;
  frameLabel?: string;
}

export interface DownloadQrOptions extends GenerateQrOptions {
  size?: number;
}

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function resolveDarkColor(presetDark: string, customDark?: string): string {
  return customDark && HEX_COLOR_PATTERN.test(customDark.trim()) ? customDark.trim() : presetDark;
}

const LOGO_URL = `${import.meta.env.BASE_URL ?? '/'}favicon.svg`.replace(/\/{2,}/g, '/');

let logoImagePromise: Promise<HTMLImageElement> | null = null;

function loadLogoImage(): Promise<HTMLImageElement> {
  if (!logoImagePromise) {
    logoImagePromise = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Logo QR gagal dimuat.'));
      image.src = LOGO_URL;
    }).catch((err) => {
      logoImagePromise = null;
      throw err;
    });
  }
  return logoImagePromise;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('QR gagal dimuat untuk kompositing.'));
    image.src = src;
  });
}

async function fetchLogoSvg(): Promise<string> {
  const response = await fetch(LOGO_URL);
  if (!response.ok) throw new Error('Logo QR gagal dimuat.');
  const markup = await response.text();
  const start = markup.indexOf('<svg');
  if (start < 0) throw new Error('Logo QR bukan SVG.');
  return markup.slice(start).trim();
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function placeSvg(markup: string, x: number, y: number, size: number): string {
  return markup.trim().replace('<svg', `<svg x="${x}" y="${y}" width="${size}" height="${size}"`);
}

/** Versi vektor dari compositeQr; proporsinya sengaja disamakan dengan PNG. */
function compositeQrSvg(
  baseSvg: string,
  options: {
    transparent: boolean;
    logoSvg: string | null;
    withFrame: boolean;
    frameLabel: string;
    dark: string;
    light: string;
  },
): string {
  const width = 512;
  const padX = options.withFrame ? Math.round(width * 0.1) : 0;
  const headerH = options.withFrame ? Math.round(width * 0.11) : 0;
  const footerH = options.withFrame ? Math.round(width * 0.16) : 0;
  const totalW = width + padX * 2;
  const totalH = width + headerH + footerH;
  const parts: string[] = [];

  if (options.withFrame) {
    const inset = Math.round(width * 0.015);
    parts.push(
      `<rect width="${totalW}" height="${totalH}" fill="#FFFFFF"/>`,
      `<rect x="${inset}" y="${inset}" width="${totalW - inset * 2}" height="${totalH - inset * 2}" rx="${Math.round(width * 0.06)}" fill="none" stroke="#E4E4E7" stroke-width="${Math.round(width * 0.006)}"/>`,
    );
  }

  const qr = placeSvg(baseSvg, padX, headerH, width);
  if (options.logoSvg) {
    const logoSize = Math.round(width * 0.22);
    const padding = Math.round(width * 0.03);
    const patchSize = logoSize + padding * 2;
    const patchX = padX + Math.round((width - patchSize) / 2);
    const patchY = headerH + Math.round((width - patchSize) / 2);
    const patch = `<rect x="${patchX}" y="${patchY}" width="${patchSize}" height="${patchSize}" rx="${Math.round(patchSize * 0.18)}"`;

    if (options.transparent && !options.withFrame) {
      parts.push(
        `<mask id="qr-logo-hole" maskUnits="userSpaceOnUse" x="0" y="0" width="${totalW}" height="${totalH}"><rect width="${totalW}" height="${totalH}" fill="#FFFFFF"/>${patch} fill="#000000"/></mask>`,
        `<g mask="url(#qr-logo-hole)">${qr}</g>`,
      );
    } else {
      parts.push(qr, `${patch} fill="${options.light}"/>`);
    }
    parts.push(placeSvg(options.logoSvg, patchX + padding, patchY + padding, logoSize));
  } else {
    parts.push(qr);
  }

  if (options.withFrame) {
    const titleSize = Math.round(width * 0.042);
    // Alias panjang diperkecil agar tidak keluar bingkai (monospace ~0.6em per huruf).
    const labelSize = Math.min(
      Math.round(width * 0.056),
      Math.floor((totalW - padX) / (Math.max(1, options.frameLabel.length) * 0.62)),
    );
    const titleY = Math.round(headerH * 0.56 + titleSize * 0.35);
    const labelY = Math.round(headerH + width + footerH * 0.48 + labelSize * 0.35);
    parts.push(
      `<text x="${totalW / 2}" y="${titleY}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="${titleSize}" font-weight="600" fill="#71717A">PINDAI TAUTAN</text>`,
      `<text x="${totalW / 2}" y="${labelY}" text-anchor="middle" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="${labelSize}" font-weight="700" fill="${options.dark}">${escapeXml(options.frameLabel)}</text>`,
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}">${parts.join('')}</svg>\n`;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

async function compositeQr(
  baseDataUrl: string,
  width: number,
  options: {
    transparent: boolean;
    withLogo: boolean;
    withFrame: boolean;
    frameLabel: string;
    dark: string;
    light: string;
  },
): Promise<string> {
  const padX = options.withFrame ? Math.round(width * 0.1) : 0;
  const headerH = options.withFrame ? Math.round(width * 0.11) : 0;
  const footerH = options.withFrame ? Math.round(width * 0.16) : 0;
  const totalW = width + padX * 2;
  const totalH = width + headerH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;

  if (options.withFrame) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, totalW, totalH);

    const borderInset = Math.max(2, Math.round(width * 0.015));
    const cardRadius = Math.round(width * 0.06);
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = Math.max(1, Math.round(width * 0.006));
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(borderInset, borderInset, totalW - borderInset * 2, totalH - borderInset * 2, cardRadius);
    } else {
      ctx.rect(borderInset, borderInset, totalW - borderInset * 2, totalH - borderInset * 2);
    }
    ctx.stroke();
  }

  const baseImage = await loadImage(baseDataUrl);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(baseImage, padX, headerH, width, width);

  if (options.transparent && !options.withFrame) {
    const [lightR, lightG, lightB] = hexToRgb(options.light);
    const imageData = ctx.getImageData(0, 0, width, width);
    const pixels = imageData.data;
    for (let i = 0; i < pixels.length; i += 4) {
      // Exact light pixels become transparent; near-white anti-alias
      // fringe within 7 levels of the light color is cleared as well.
      if (
        Math.abs(pixels[i] - lightR) <= 7 &&
        Math.abs(pixels[i + 1] - lightG) <= 7 &&
        Math.abs(pixels[i + 2] - lightB) <= 7
      ) {
        pixels[i + 3] = 0;
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  let logo: HTMLImageElement | null = null;
  if (options.withLogo) {
    try {
      logo = await loadLogoImage();
    } catch (err) {
      console.error('Logo QR gagal dimuat; QR dibuat tanpa logo:', err);
    }
  }

  if (logo) {
    const logoSize = Math.round(width * 0.22);
    const padding = Math.max(4, Math.round(width * 0.03));
    const patchSize = logoSize + padding * 2;
    const patchX = padX + Math.round((width - patchSize) / 2);
    const patchY = headerH + Math.round((width - patchSize) / 2);
    const radius = Math.round(patchSize * 0.18);

    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(patchX, patchY, patchSize, patchSize, radius);
    } else {
      ctx.rect(patchX, patchY, patchSize, patchSize);
    }
    if (options.transparent && !options.withFrame) {
      ctx.clip();
      ctx.clearRect(patchX, patchY, patchSize, patchSize);
    } else {
      ctx.fillStyle = options.light;
      ctx.fill();
    }
    ctx.restore();

    ctx.drawImage(logo, patchX + padding, patchY + padding, logoSize, logoSize);
  }

  if (options.withFrame) {
    ctx.fillStyle = '#71717A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(10, Math.round(width * 0.042))}px Inter, system-ui, sans-serif`;
    ctx.fillText('PINDAI TAUTAN', totalW / 2, Math.round(headerH * 0.56));

    ctx.fillStyle = options.dark;
    ctx.font = `700 ${Math.max(12, Math.round(width * 0.056))}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(options.frameLabel, totalW / 2, headerH + width + Math.round(footerH * 0.48), totalW - padX);
  }

  return canvas.toDataURL('image/png');
}

export async function generateQrDataUrl(
  shortUrl: string,
  width = 224,
  options: GenerateQrOptions = {},
): Promise<string> {
  const preset = getQrPreset(options.preset);
  const dark = resolveDarkColor(preset.dark, options.customDark);
  const transparent = options.transparent === true;
  const withLogo = options.withLogo === true;
  const withFrame = options.withFrame === true;
  const frameLabel =
    options.frameLabel?.trim() || shortUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');

  const baseDataUrl = await QRCode.toDataURL(shortUrl, {
    width,
    margin: 1,
    errorCorrectionLevel: withLogo ? 'H' : 'M',
    color: {
      dark,
      light: preset.light,
    },
  });

  if (!transparent && !withLogo && !withFrame) return baseDataUrl;
  if (typeof document === 'undefined') return baseDataUrl;

  return compositeQr(baseDataUrl, width, {
    transparent,
    withLogo,
    withFrame,
    frameLabel,
    dark,
    light: preset.light,
  });
}

export async function generateQrSvg(
  shortUrl: string,
  options: GenerateQrOptions = {},
): Promise<string> {
  const preset = getQrPreset(options.preset);
  const dark = resolveDarkColor(preset.dark, options.customDark);
  const transparent = options.transparent === true;
  const withLogo = options.withLogo === true;
  const withFrame = options.withFrame === true;

  const baseSvg = await QRCode.toString(shortUrl, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: withLogo ? 'H' : 'M',
    color: {
      dark,
      light: transparent ? '#00000000' : preset.light,
    },
  });

  let logoSvg: string | null = null;
  if (withLogo) {
    try {
      logoSvg = await fetchLogoSvg();
    } catch (err) {
      console.error('Logo QR gagal dimuat; SVG dibuat tanpa logo:', err);
    }
  }
  if (!logoSvg && !withFrame) return baseSvg;

  return compositeQrSvg(baseSvg, {
    transparent,
    logoSvg,
    withFrame,
    frameLabel:
      options.frameLabel?.trim() || shortUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
    dark,
    light: preset.light,
  });
}

export async function downloadQrSvg(
  shortUrl: string,
  code = 'ringkas',
  options: GenerateQrOptions = {},
): Promise<void> {
  const svg = await generateQrSvg(shortUrl, options);
  const blob = new Blob([svg], {type: 'image/svg+xml;charset=utf-8'});
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `qr-rks-${code}.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function copyQrPngToClipboard(
  shortUrl: string,
  options: DownloadQrOptions = {},
): Promise<void> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    throw new Error('Penyalinan gambar QR tidak didukung di browser ini.');
  }
  const size: QrDownloadSize = QR_DOWNLOAD_SIZES.includes(options.size as QrDownloadSize)
    ? (options.size as QrDownloadSize)
    : 512;
  const dataUrl = await generateQrDataUrl(shortUrl, size, options);
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  await navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
}

export async function downloadQrPng(
  shortUrl: string,
  code = 'ringkas',
  options: DownloadQrOptions = {},
): Promise<void> {
  const size: QrDownloadSize = QR_DOWNLOAD_SIZES.includes(options.size as QrDownloadSize)
    ? (options.size as QrDownloadSize)
    : 512;
  const dataUrl = await generateQrDataUrl(shortUrl, size, options);
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = `qr-rks-${code}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
