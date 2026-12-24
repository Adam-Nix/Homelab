import { describe, expect, it, vi } from 'vitest';
import { appConfig } from '~/app.config';
import { imageName } from './image-name';
import { parseImages } from './parse-images';

const images = (text: string) => {
  const result = parseImages(text);
  return result.ok ? result.images : result.error;
};

describe('imageName', () => {
  it.each([
    ['nginx', 'nginx'],
    ['library/redis:7', 'redis'],
    ['docker.io/library/postgres:16-alpine', 'postgres'],
    ['lscr.io/linuxserver/jellyfin:latest', 'linuxserver/jellyfin'],
    ['localhost:5000/team/tool', 'team/tool'],
    ['ghcr.io/immich-app/immich-server:${VERSION:-release}', 'immich-app/immich-server'],
    ['${REGISTRY}/gitea/gitea@sha256:0123abc', 'gitea/gitea'],
    ['registry.example.lan:5000/app:v1.2.3', 'app'],
  ])('cuts %s down to %s', (reference, name) => {
    expect(imageName(reference)).toBe(name);
  });

  it.each(['', '${IMAGE}', 'not a name', 'http://x y', 'a'.repeat(600)])('drops %j', (reference) => {
    expect(imageName(reference)).toBeNull();
  });
});

describe('a variable with a default', () => {
  it.each([
    ['${IMMICH_IMAGE:-ghcr.io/immich-app/immich-server:release}', 'immich-app/immich-server'],
    ['${IMAGE-nginx}:1.2', 'nginx'],
    ['${A:-${B:-redis:7}}', 'redis'],
    ['linuxserver/sonarr:${TAG:-latest}', 'linuxserver/sonarr'],
  ])('reads %s', (reference, name) => {
    expect(imageName(reference)).toBe(name);
  });
});

describe('parseImages', () => {
  it('keeps image names and nothing else', () => {
    const result = parseImages(`
# secret comment
services:
  db:
    image: postgres:16
    hostname: nas.home.lan
    environment:
      POSTGRES_PASSWORD: hunter2-very-secret
    ports: ['192.168.1.2:5432:5432']
    volumes: [/srv/private:/data]
    labels: { traefik.host: private.example.com }
`);
    expect(result).toEqual({ ok: true, images: ['postgres'] });
  });

  it('follows anchors and merge keys, and lists each image once', () => {
    expect(
      images(`
x-base: &base
  image: nginx:1
services:
  a: *base
  b:
    <<: *base
  c:
    <<: [*base]
    image: redis
`),
    ).toEqual(['nginx', 'redis']);
  });

  it('reads every document in a file', () => {
    expect(images('services: {a: {image: one}}\n---\nservices: {b: {image: two}}')).toEqual(['one', 'two']);
  });

  it('refuses a file made to multiply', () => {
    const bomb = ['a: &a [x,x,x,x,x,x,x,x,x,x]'];
    let last = 'a';
    for (const next of 'bcdefghijklmnop') {
      bomb.push(`${next}: &${next} [${Array(10).fill(`*${last}`).join(',')}]`);
      last = next;
    }
    expect(images(`${bomb.join('\n')}\nservices: {s: {image: *a}}`)).toBe('too-complex');
  });

  it('does not expand aliases it is allowed to have', () => {
    const lines = ['a: &a [x,x,x,x,x,x,x,x,x]'];
    for (const [from, to] of ['ab', 'bc', 'cd', 'de', 'ef', 'fg', 'gh', 'hi']) {
      lines.push(`${to}: &${to} [${Array(9).fill(`*${from}`).join(',')}]`);
    }
    expect(images(`${lines.join('\n')}\nservices: {s: {image: nginx, x: *i}}`)).toEqual(['nginx']);
  });

  it('survives a service that merges itself', () => {
    expect(images('services:\n  a: &a\n    <<: *a')).toEqual([]);
  });

  it('refuses a file over the size limit before parsing it', () => {
    expect(images(`services: {}\n#${'é'.repeat(appConfig.compose.maxBytes / 2)}`)).toBe('too-big');
  });

  it('refuses too many services', () => {
    const many = Array.from({ length: 201 }, (_, i) => `  s${i}: {image: a}`).join('\n');
    expect(images(`services:\n${many}`)).toBe('too-many-services');
  });

  it('gives a code for deep nesting instead of crashing', () => {
    expect(['unreadable', 'no-services']).toContain(images('['.repeat(100_000)));
  });

  it.each([
    ['', 'no-services'],
    ['just words', 'no-services'],
    ['- a\n- b', 'no-services'],
    ['services: nginx', 'no-services'],
    ['services: [a, b]', 'no-services'],
    ['services:\n  a: null\n  b: 4\n  c: {image: [x]}\n  d: {image: 7}', []],
    ['services:\n\ta: 1', 'unreadable'],
    ['services: !!js/function "x"\n  : :', 'unreadable'],
  ])('copes with %j', (text, expected) => {
    expect(images(text)).toEqual(expected);
  });

  it('writes nothing to the console, where the file would be quoted', () => {
    const spies = (['log', 'warn', 'error'] as const).map((name) => vi.spyOn(console, name));
    images('services: !custom-tag\n  a: {image: !other secret-value}');
    images('a: [unclosed secret-value');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
