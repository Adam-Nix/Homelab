/** Settings, read once when the service starts. See `docs/deploy-truenas.md`. */
export interface Config {
  port: number;
  /** Where people reach the site. Links in e-mails use the first. */
  origins: string[];
  databaseUrl: string;
  mail: { url: string; from: string } | null;
}

function originOf(text: string): string {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(
      `SITE_ORIGIN must be an address such as https://homelab.example.com or http://192.168.1.20:30300, not ${JSON.stringify(text)}`,
    );
  }
  return url.origin;
}

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const origins = (env.SITE_ORIGIN ?? '')
    .split(',')
    .map((one) => one.trim())
    .filter(Boolean)
    .map(originOf);
  if (origins.length === 0) {
    throw new Error(
      'Set SITE_ORIGIN to the address people type to reach the site, such as http://192.168.1.20:30300',
    );
  }
  if (!env.DATABASE_URL && !env.PGHOST) {
    throw new Error(
      'Set PGHOST, PGUSER, PGPASSWORD and PGDATABASE, or DATABASE_URL, so the database can be found',
    );
  }
  if (env.SMTP_URL && !env.MAIL_FROM) {
    throw new Error('SMTP_URL is set, so MAIL_FROM must be too, such as "Homelab <homelab@example.com>"');
  }
  return {
    port: Number(env.PORT ?? 4000),
    origins,
    databaseUrl: env.DATABASE_URL ?? '',
    mail: env.SMTP_URL && env.MAIL_FROM ? { url: env.SMTP_URL, from: env.MAIL_FROM } : null,
  };
}
