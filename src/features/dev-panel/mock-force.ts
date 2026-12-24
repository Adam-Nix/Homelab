/** The cookie the mock reads to decide what should go wrong. */
export interface Forced {
  operation: string;
  status: number | 'malformed' | 'offline' | 'slow';
}

export const failures: Forced['status'][] = [
  401,
  403,
  404,
  409,
  412,
  422,
  429,
  500,
  'malformed',
  'offline',
  'slow',
];

const name = 'mock_force';

export function readForced(cookies: string): Forced | null {
  const found = cookies.split('; ').find((one) => one.startsWith(`${name}=`));
  if (!found) return null;
  try {
    // Written by `forceCookie` below, so it has this shape.
    return JSON.parse(decodeURIComponent(found.slice(name.length + 1))) as Forced;
  } catch {
    return null;
  }
}

export const forceCookie = (forced: Forced | null) =>
  forced
    ? `${name}=${encodeURIComponent(JSON.stringify(forced))}; Path=/; SameSite=Lax`
    : `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
