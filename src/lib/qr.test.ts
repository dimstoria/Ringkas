import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const qrcode = vi.hoisted(() => ({
  toDataURL: vi.fn(),
  toString: vi.fn(),
}));

vi.mock('qrcode', () => ({default: qrcode}));

import {downloadQrPng, generateQrDataUrl, generateQrSvg} from './qr.js';

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private currentSrc = '';

  set src(value: string) {
    this.currentSrc = value;
    queueMicrotask(() => this.onload?.());
  }

  get src(): string {
    return this.currentSrc;
  }
}

function installFakeCanvas(pixels: Uint8ClampedArray) {
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: '',
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({data: pixels, width: 2, height: 2})),
    putImageData: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
    clip: vi.fn(),
    clearRect: vi.fn(),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
    toDataURL: vi.fn(() => 'data:image/png;base64,composite'),
  };
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('document', {
    createElement: vi.fn(() => canvas),
  });
  return {ctx, canvas};
}

describe('generateQrDataUrl', () => {
  beforeEach(() => {
    qrcode.toDataURL.mockReset();
    qrcode.toDataURL.mockResolvedValue('data:image/png;base64,abc');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the exact legacy defaults without options', async () => {
    await generateQrDataUrl('https://ringkas.example/abc12');

    expect(qrcode.toDataURL).toHaveBeenCalledWith('https://ringkas.example/abc12', {
      width: 224,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {dark: '#181613', light: '#FFFFFF'},
    });
  });

  it('passes a custom width through for large downloads', async () => {
    await generateQrDataUrl('https://rks.biz.id/abc12', 512);

    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      'https://rks.biz.id/abc12',
      expect.objectContaining({width: 512}),
    );
  });

  it('uses the selected preset colors', async () => {
    await generateQrDataUrl('https://rks.biz.id/abc12', 224, {preset: 'biru'});

    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      'https://rks.biz.id/abc12',
      expect.objectContaining({
        errorCorrectionLevel: 'M',
        color: {dark: '#1E3A8A', light: '#FFFFFF'},
      }),
    );
  });

  it('switches error correction to H when the center logo is enabled', async () => {
    await generateQrDataUrl('https://rks.biz.id/abc12', 224, {withLogo: true});

    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      'https://rks.biz.id/abc12',
      expect.objectContaining({errorCorrectionLevel: 'H'}),
    );
  });

  it('clears light pixels to transparent via canvas compositing', async () => {
    const pixels = new Uint8ClampedArray([
      255, 255, 255, 255,
      24, 22, 19, 255,
      255, 255, 255, 255,
      250, 250, 250, 255,
      240, 240, 240, 255,
    ]);
    const {ctx} = installFakeCanvas(pixels);

    const result = await generateQrDataUrl('https://rks.biz.id/abc12', 224, {
      transparent: true,
    });

    expect(result).toBe('data:image/png;base64,composite');
    expect(ctx.imageSmoothingEnabled).toBe(false);
    expect(ctx.putImageData).toHaveBeenCalledTimes(1);
    expect(pixels[3]).toBe(0);
    expect(pixels[7]).toBe(255);
    expect(pixels[11]).toBe(0);
    // Near-white anti-alias fringe (250) is cleared; a clearly darker
    // pixel (240) is left untouched.
    expect(pixels[15]).toBe(0);
    expect(pixels[19]).toBe(255);
  });

  it('draws the center logo at about a quarter width with transparent clearing', async () => {
    const pixels = new Uint8ClampedArray([255, 255, 255, 255]);
    const {ctx} = installFakeCanvas(pixels);

    await generateQrDataUrl('https://rks.biz.id/abc12', 224, {
      transparent: true,
      withLogo: true,
    });

    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      'https://rks.biz.id/abc12',
      expect.objectContaining({errorCorrectionLevel: 'H'}),
    );
    expect(ctx.clearRect).toHaveBeenCalled();
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    const logoCall = ctx.drawImage.mock.calls[1];
    expect(logoCall[0]).toBeInstanceOf(FakeImage);
    expect((logoCall[0] as FakeImage).src).toContain('favicon.svg');
    expect(logoCall.slice(1)).toEqual([88, 88, 49, 49]);
  });

  it('fills the logo patch with the light preset color when not transparent', async () => {
    const pixels = new Uint8ClampedArray([255, 255, 255, 255]);
    const {ctx} = installFakeCanvas(pixels);

    await generateQrDataUrl('https://rks.biz.id/abc12', 224, {withLogo: true});

    expect(ctx.imageSmoothingEnabled).toBe(false);
    expect(ctx.fillStyle).toBe('#FFFFFF');
    expect(ctx.fill).toHaveBeenCalledTimes(1);
    expect(ctx.clearRect).not.toHaveBeenCalled();
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
  });

  it('still produces a QR without the logo when the logo image fails to load', async () => {
    vi.resetModules();
    qrcode.toDataURL.mockReset();
    qrcode.toDataURL.mockResolvedValue('data:image/png;base64,abc');

    class FailingImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private currentSrc = '';

      set src(value: string) {
        this.currentSrc = value;
        queueMicrotask(() => {
          if (value.includes('favicon')) this.onerror?.();
          else this.onload?.();
        });
      }

      get src(): string {
        return this.currentSrc;
      }
    }

    const pixels = new Uint8ClampedArray([255, 255, 255, 255]);
    const {ctx} = installFakeCanvas(pixels);
    vi.stubGlobal('Image', FailingImage);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const fresh = await import('./qr.js');
    const result = await fresh.generateQrDataUrl('https://rks.biz.id/abc12', 224, {
      withLogo: true,
    });

    expect(result).toBe('data:image/png;base64,composite');
    // Only the base QR is drawn; no logo drawImage call happens.
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(ctx.fill).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('downloadQrPng', () => {
  beforeEach(() => {
    qrcode.toDataURL.mockReset();
    qrcode.toDataURL.mockResolvedValue('data:image/png;base64,abc');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to a 512px download with the legacy colors', async () => {
    const anchor = {href: '', download: '', click: vi.fn()};
    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchor),
      body: {appendChild: vi.fn(), removeChild: vi.fn()},
    });

    await downloadQrPng('https://rks.biz.id/abc12', 'abc12');

    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      'https://rks.biz.id/abc12',
      expect.objectContaining({
        width: 512,
        errorCorrectionLevel: 'M',
        color: {dark: '#181613', light: '#FFFFFF'},
      }),
    );
    expect(anchor.href).toBe('data:image/png;base64,abc');
    expect(anchor.download).toBe('qr-rks-abc12.png');
  });

  it('uses the selected download size', async () => {
    const anchor = {href: '', download: '', click: vi.fn()};
    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchor),
      body: {appendChild: vi.fn(), removeChild: vi.fn()},
    });

    await downloadQrPng('https://rks.biz.id/abc12', 'abc12', {size: 2048});

    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      'https://rks.biz.id/abc12',
      expect.objectContaining({width: 2048}),
    );
  });

  it('supports custom hex dark color and SVG generation', async () => {
    qrcode.toString.mockResolvedValue('<svg></svg>');

    await generateQrDataUrl('https://rks.biz.id/abc12', 224, {customDark: '#0F172A'});
    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      'https://rks.biz.id/abc12',
      expect.objectContaining({color: {dark: '#0F172A', light: '#FFFFFF'}}),
    );

    const svg = await generateQrSvg('https://rks.biz.id/abc12', {
      customDark: '#0F172A',
      transparent: true,
    });
    expect(svg).toBe('<svg></svg>');
    expect(qrcode.toString).toHaveBeenCalledWith('https://rks.biz.id/abc12', {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {dark: '#0F172A', light: '#00000000'},
    });
  });
});

describe('generateQrSvg with logo and frame', () => {
  const BASE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 27 27"><path d="M1 1"/></svg>';
  const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path id="logo"/></svg>';

  beforeEach(() => {
    qrcode.toString.mockReset();
    qrcode.toString.mockResolvedValue(BASE);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(LOGO)));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the logo and the escaped frame label in the file', async () => {
    const svg = await generateQrSvg('https://rks.biz.id/abc12', {
      withLogo: true,
      withFrame: true,
      frameLabel: 'rks.biz.id/a&b',
    });
    expect(svg).toContain('id="logo"');
    expect(svg).toContain('PINDAI TAUTAN');
    expect(svg).toContain('rks.biz.id/a&amp;b');
    expect(svg).not.toContain('<mask');
  });

  it('cuts a transparent hole behind the logo when the background is transparent', async () => {
    const svg = await generateQrSvg('https://rks.biz.id/abc12', {withLogo: true, transparent: true});
    expect(svg).toContain('<mask');
    expect(svg).not.toContain('PINDAI TAUTAN');
  });

  it('falls back to the plain QR when the logo cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', {status: 404})));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await generateQrSvg('https://rks.biz.id/abc12', {withLogo: true})).toBe(BASE);
    errorSpy.mockRestore();
  });
});
