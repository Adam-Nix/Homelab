/** Empty means "not given". Anything outside the range is refused with `undefined`. */
export function readAmount(raw: string, max: number, min: number, whole: boolean) {
  const text = raw.trim();
  if (!text) return null;
  const value = Number(text.replace(',', '.'));
  if (!Number.isFinite(value) || value < min || value > max) return undefined;
  return whole && !Number.isInteger(value) ? undefined : value;
}
