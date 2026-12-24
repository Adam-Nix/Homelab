/** The same address `playwright.config.ts` serves on, for requests made outside a page. */
export const baseURL = `http://localhost:${process.env.E2E_PORT ?? '4173'}`;
