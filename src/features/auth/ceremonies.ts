import { browserApi } from '~/api/browser-client';
import { creationOptions, credentialJson, requestOptions } from './passkey';

/** Makes a passkey on this device and hands it to the service, which signs the person in. */
export async function registerPasskey(
  who: { handle: string; displayName: string; acceptPrivacyWarning?: boolean },
  inviteCode?: string,
) {
  const api = await browserApi();
  const { data } = await api.passkeyRegisterOptions({ body: who });
  // With `publicKey` set, the browser can only give back a public key credential, or throw.
  const credential = (await navigator.credentials.create({
    publicKey: creationOptions(data.publicKey),
  })) as PublicKeyCredential;
  const answer = await api.passkeyRegister({
    body: { challengeId: data.challengeId, credential: credentialJson(credential), inviteCode },
  });
  return answer.data;
}

export async function signInWithPasskey(options: { autofill?: boolean; signal?: AbortSignal } = {}) {
  const api = await browserApi();
  const { data } = await api.passkeySignInOptions();
  const credential = (await navigator.credentials.get({
    publicKey: requestOptions(data.publicKey),
    ...(options.autofill ? { mediation: 'conditional' as const } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  })) as PublicKeyCredential;
  const answer = await api.passkeySignIn({
    body: { challengeId: data.challengeId, credential: credentialJson(credential) },
  });
  return answer.data;
}
