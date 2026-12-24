import { checkText } from '~/privacy/guard';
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
