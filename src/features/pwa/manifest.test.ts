import { manifest } from './manifest';

it('lists one picture of each shape while they are stand-ins', () => {
  const shapes = manifest({ share: true }).screenshots.map((one) => one.form_factor);
  expect(shapes).toEqual(['narrow', 'wide']);
});
