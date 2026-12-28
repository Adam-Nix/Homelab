import { checkText } from '~/privacy/guard';
import type { HardwareInput } from '~/api/contract/racks';
import { looksPrivate, looksSecret } from './problems';

/**
 * The server's own run of the privacy guard. The matched text is never put in
 * the reply. `accept` lets warnings through, but never a likely secret.
 */
export function screen(fields: [field: string, text: string | undefined][], accept = false): void {
  const secrets: string[] = [];
  const warnings: string[] = [];
  for (const [field, text] of fields) {
    const findings = checkText(text ?? '');
    if (findings.some((finding) => finding.severity === 'block')) secrets.push(field);
    else if (findings.length > 0) warnings.push(field);
  }
  if (secrets.length > 0) {
    throw looksSecret(secrets.map((field) => ({ field, message: 'Remove the key or password.' })));
  }
  if (warnings.length > 0 && !accept) {
    throw looksPrivate(
      warnings.map((field) => ({ field, message: 'This looks like an address, a name or a port.' })),
    );
  }
}

/** The names of machines, less those the service has held before and so has asked about. */
export function screenMachines(given: HardwareInput[], before: HardwareInput[], accept?: boolean): void {
  const known = new Set(before.map((one) => one.name));
  screen(
    given.flatMap(({ name }, index): [string, string][] =>
      name === undefined || known.has(name) ? [] : [[`hardware.${index}.name`, name]],
    ),
    accept,
  );
}
