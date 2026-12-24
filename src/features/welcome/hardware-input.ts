/** A typed number within range, `null` for an empty field, `undefined` for nonsense. */
export function optionalNumber(typed: string, min: number, max: number, whole: boolean) {
  const value = typed.trim().replace(',', '.');
  if (!value) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) return undefined;
  return whole && !Number.isInteger(number) ? undefined : number;
}
