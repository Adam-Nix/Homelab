import { creationOptions, credentialJson, fromBase64Url, requestOptions, toBase64Url } from './passkey';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const listed = (data: unknown) => [...new Uint8Array(data as ArrayBuffer)];

// jsdom has no PublicKeyCredential, so these run the fallback an older browser would.
describe('passkey JSON without the browser helpers', () => {
  it('round-trips bytes through base64url', () => {
    const data = bytes(0, 251, 255, 62, 63);
    const text = toBase64Url(data);
    expect(text).not.toMatch(/[+/=]/);
    expect([...fromBase64Url(text)]).toEqual(listed(data));
  });

  it('decodes the binary parts of creation options', () => {
    const options = creationOptions({
      challenge: 'AQID',
      user: { id: 'BAU', name: 'mara', displayName: 'Mara' },
      rp: { name: 'Homelab', id: 'localhost' },
      excludeCredentials: [{ id: 'Bg', type: 'public-key' }],
    });
    expect(listed(options.challenge)).toEqual([1, 2, 3]);
    expect(listed(options.user.id)).toEqual([4, 5]);
    expect(listed(options.excludeCredentials?.[0]?.id)).toEqual([6]);
    expect(options.user.name).toBe('mara');
  });

  it('decodes the binary parts of sign-in options', () => {
    const options = requestOptions({ challenge: 'AQID', rpId: 'localhost', allowCredentials: [] });
    expect(listed(options.challenge)).toEqual([1, 2, 3]);
    expect(options.rpId).toBe('localhost');
  });

  it('encodes a sign-in answer', () => {
    const credential = {
      id: 'abc',
      rawId: bytes(1),
      type: 'public-key',
      response: {
        clientDataJSON: bytes(2),
        authenticatorData: bytes(3),
        signature: bytes(4),
        userHandle: null,
      },
      getClientExtensionResults: () => ({}),
    };
    // Only the parts the encoder reads are needed here.
    expect(credentialJson(credential as unknown as PublicKeyCredential)).toEqual({
      id: 'abc',
      rawId: 'AQ',
      type: 'public-key',
      response: { clientDataJSON: 'Ag', authenticatorData: 'Aw', signature: 'BA' },
      clientExtensionResults: {},
    });
  });
});
