/**
 * React Aria adds one small stylesheet of its own. The content security policy
 * blocks it without the page's nonce, which React Aria reads from this global.
 */
if (typeof document !== 'undefined') {
  const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
  if (nonce) Object.assign(globalThis, { __webpack_nonce__: nonce });
}
