/**
 * Sent with every page. Styles need no inline allowance, because nothing in
 * the app writes a `style` attribute into HTML.
 */
export function setPageSecurity(headers: Headers, nonce: string) {
  // The dev server injects its own scripts and styles and talks over a socket.
  const dev = import.meta.env.DEV;
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    dev ? "connect-src 'self' ws:" : "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  headers.set('Content-Security-Policy', policy.join('; '));
}
