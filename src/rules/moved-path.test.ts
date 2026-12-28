import { movedPath } from './moved-path';

it.each([
  ['/my-rack', '/my-homelab'],
  ['/my-rack/', '/my-homelab/'],
  ['/my-rack/add', '/my-homelab/add'],
  ['/my-racket', null],
  ['/@ada/my-rack', null],
  ['/my-homelab', null],
])('%s is now at %s', (old, now) => {
  expect(movedPath(old)).toBe(now);
});
