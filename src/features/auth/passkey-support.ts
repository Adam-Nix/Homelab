/** What a page has to know about passkeys before one is used. The rest is in `passkey.ts`. */
export const passkeysSupported = () =>
  typeof window !== 'undefined' && 'PublicKeyCredential' in window && 'credentials' in navigator;

/** Whether saved passkeys can be offered in the e-mail field's own autofill list. */
export async function autofillSupported() {
  if (!passkeysSupported() || !('isConditionalMediationAvailable' in PublicKeyCredential)) return false;
  return PublicKeyCredential.isConditionalMediationAvailable().catch(() => false);
}

// Browsers throw `DOMException`s, which not every environment counts as an `Error`.
const nameOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'name' in error ? error.name : null;

/** Closing the prompt, or letting it time out, is a choice and not a fault. */
export const wasCancelled = (error: unknown) =>
  ['NotAllowedError', 'AbortError'].includes(String(nameOf(error)));

export const alreadyRegistered = (error: unknown) => nameOf(error) === 'InvalidStateError';
