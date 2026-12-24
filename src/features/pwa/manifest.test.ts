import { manifest } from './manifest';

it('shows two pictures of each shape, every one different', () => {
  const { screenshots } = manifest({ share: true });
  expect(screenshots.map((one) => one.form_factor)).toEqual(['narrow', 'narrow', 'wide', 'wide']);
  expect(new Set(screenshots.map((one) => one.src)).size).toBe(4);
  expect(new Set(screenshots.map((one) => one.label)).size).toBe(4);
});
