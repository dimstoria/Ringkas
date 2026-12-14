export const PROD_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob: https://cdn.jsdelivr.net https://unpkg.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com https://*.spline.design",
  "img-src 'self' data: blob: https://*.spline.design",
  "media-src 'self' data: blob: https://*.spline.design",
  "connect-src 'self' https://*.spline.design https://unpkg.com https://cdn.jsdelivr.net https://www.gstatic.com https://fonts.gstatic.com https://cdnjs.cloudflare.com https://esm.sh data: blob:",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

export function getSecurityHeaders(isProd: boolean): Record<string, string> {
  if (!isProd) return SECURITY_HEADERS;
  return {
    ...SECURITY_HEADERS,
    'Content-Security-Policy': PROD_CONTENT_SECURITY_POLICY,
  };
}
