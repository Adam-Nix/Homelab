/**
 * Passkeys through the browser, using the JSON forms the contract passes on.
 * Browsers without the JSON helpers get the same conversion done here.
 */
type Json = Record<string, unknown>;

interface Descriptor {
  id: string;
  type: PublicKeyCredentialType;
  transports?: AuthenticatorTransport[];
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function toBase64Url(data: ArrayBuffer): string {
  let binary = '';
  for (const byte of new Uint8Array(data)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

const descriptors = (list: Descriptor[] | undefined) =>
  list?.map((one) => ({ ...one, id: fromBase64Url(one.id) }));

// The browser's types for these helpers promise more than older browsers have.
const native = (name: 'parseCreationOptionsFromJSON' | 'parseRequestOptionsFromJSON') =>
  typeof PublicKeyCredential !== 'undefined' && name in PublicKeyCredential;

export function creationOptions(json: Json): PublicKeyCredentialCreationOptions {
  if (native('parseCreationOptionsFromJSON')) {
    // The contract says the service sends WebAuthn's own JSON.
    return PublicKeyCredential.parseCreationOptionsFromJSON(
      json as unknown as PublicKeyCredentialCreationOptionsJSON,
    );
  }
  // Same shape, with the binary parts still as text.
  const options = json as unknown as PublicKeyCredentialCreationOptionsJSON;
  return {
    ...(options as unknown as PublicKeyCredentialCreationOptions),
    challenge: fromBase64Url(options.challenge),
    user: { ...options.user, id: fromBase64Url(options.user.id) },
    excludeCredentials: descriptors(options.excludeCredentials as Descriptor[] | undefined),
  };
}

export function requestOptions(json: Json): PublicKeyCredentialRequestOptions {
  if (native('parseRequestOptionsFromJSON')) {
    return PublicKeyCredential.parseRequestOptionsFromJSON(
      json as unknown as PublicKeyCredentialRequestOptionsJSON,
    );
  }
  const options = json as unknown as PublicKeyCredentialRequestOptionsJSON;
  return {
    ...(options as unknown as PublicKeyCredentialRequestOptions),
    challenge: fromBase64Url(options.challenge),
    allowCredentials: descriptors(options.allowCredentials as Descriptor[] | undefined),
  };
}

export function credentialJson(credential: PublicKeyCredential): Json {
  if ('toJSON' in credential && typeof credential.toJSON === 'function') {
    return credential.toJSON() as unknown as Json;
  }
  const response = credential.response;
  const encoded: Json = { clientDataJSON: toBase64Url(response.clientDataJSON) };
  if ('attestationObject' in response) {
    const made = response as AuthenticatorAttestationResponse;
    encoded.attestationObject = toBase64Url(made.attestationObject);
    encoded.transports = 'getTransports' in made ? made.getTransports() : [];
  } else {
    const used = response as AuthenticatorAssertionResponse;
    encoded.authenticatorData = toBase64Url(used.authenticatorData);
    encoded.signature = toBase64Url(used.signature);
    if (used.userHandle) encoded.userHandle = toBase64Url(used.userHandle);
  }
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    response: encoded,
    clientExtensionResults: credential.getClientExtensionResults(),
  };
}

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
