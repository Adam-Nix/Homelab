import { readPageMessage, readPush, sameOriginPath } from './messages';

const origin = 'https://rack.example';

describe('messages from outside', () => {
  it('knows only its own three page messages', () => {
    expect(readPageMessage({ type: 'skip-waiting', extra: 1 })).toEqual({ type: 'skip-waiting' });
    for (const data of [null, 'skip-waiting', {}, { type: 'delete-everything' }]) {
      expect(readPageMessage(data)).toBeNull();
    }
  });

  it('accepts only paths on this site', () => {
    expect(sameOriginPath('/@mara?app=immich', origin)).toBe('/@mara?app=immich');
    for (const value of [
      '//evil.example',
      '/\\evil.example',
      '/\t/evil.example',
      'https://evil.example',
      'javascript:alert(1)',
      'notifications',
      7,
    ]) {
      expect(sameOriginPath(value, origin)).toBeNull();
    }
  });

  it('turns a push into fixed wording, whatever else it carries', () => {
    const notice = readPush('{"kind":"copied","url":"/notifications","body":"a secret"}', origin);
    expect(notice).toEqual({
      kind: 'copied',
      body: 'Someone copied an app from your rack.',
      path: '/notifications',
    });
    expect(readPush('{"kind":"followed","url":"https://evil.example"}', origin)?.path).toBe('/notifications');
    for (const text of [undefined, '', 'nonsense', '{}', '{"kind":"reply"}', '{"kind":"toString"}']) {
      expect(readPush(text, origin)).toBeNull();
    }
  });
});
