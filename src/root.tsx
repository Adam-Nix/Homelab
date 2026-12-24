// First, because the first stylesheet sets the order of the cascade layers.
import '~/design/tokens.css';
import '~/design/base.css';
import '~/design/print.css';
import { HydrationBoundary, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useMatches,
  useRouteLoaderData,
} from 'react-router';
import { setRequestSession } from '~/api/browser-client';
import { queries } from '~/api/queries';
import { appConfig } from '~/app.config';
import { PreferencesProvider } from '~/app/PreferencesProvider';
import { RouteError } from '~/app/RouteError';
import { defaultPreferences, preferenceAttributes, readPreferences } from '~/app/preferences';
import { browserQueryClient, createQueryClient } from '~/app/query-client';
import type { RouteData } from '~/app/route-data';
import { loadOnServer } from '~/app/route-data.server';
import { useSession } from '~/app/session';
import { Shell } from '~/app/shell/Shell';
import type { Site } from '~/app/site';
import { LocaleContext } from '~/components/Time';
import { ToastPages, ToastProvider } from '~/components/Toasts';
import { env } from '~/env.server';
import { DevPanel } from '~/features/dev-panel/DevPanel';
import { useShortcuts } from '~/features/pages/use-shortcuts';
import { PwaRoot } from '~/features/pwa/PwaRoot';
import { useAccountGuard } from '~/offline/use-account-guard';
import type { Route } from './+types/root';

function pickLocale(header: string | null) {
  const first = header?.split(',')[0]?.split(';')[0]?.trim() ?? '';
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(first)[0] ?? 'en-IE';
  } catch {
    // A malformed header is not worth an error page.
    return 'en-IE';
  }
}

/** A service that accepts and never answers must not hold every page for long. */
const sessionPatience = 1000;

/** The answer if it comes soon and is one, and otherwise nothing: the browser then asks. */
async function soon(asked: Promise<RouteData>): Promise<RouteData> {
  const nothing: RouteData = { dehydrated: null };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<RouteData>((resolve) => {
    timer = setTimeout(resolve, sessionPatience, nothing);
  });
  try {
    return await Promise.race([asked, late]);
  } catch {
    return nothing;
  } finally {
    clearTimeout(timer);
  }
}

export async function loader({ request }: Route.LoaderArgs) {
  const site: Site = {
    mock: env.mode === 'mock',
    origin: env.siteOrigin || new URL(request.url).origin,
    locale: pickLocale(request.headers.get('Accept-Language')),
    renderedAt: new Date().toISOString(),
  };
  // The offline page is saved without cookies and shown to whoever is here, so it says nothing
  // about who that is. Without an answer a page still works: the browser asks.
  const forNobody = new URL(request.url).pathname === '/offline';
  const { dehydrated } = await soon(
    loadOnServer(request, (api) => (forNobody ? [] : [queries.session(api)])),
  );
  return { dehydrated, site, preferences: readPreferences(request.headers.get('Cookie')) };
}

/** The session is kept fresh by its query, so moving between pages never reloads this. */
export const shouldRevalidate = () => false;

export const links: Route.LinksFunction = () => [
  {
    rel: 'preload',
    href: '/fonts/archivo-latin.woff2',
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  },
  { rel: 'icon', href: '/icons/icon.svg', type: 'image/svg+xml' },
  { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
  // With cookies, so that installing also works behind a sign-in page such as Cloudflare Access.
  { rel: 'manifest', href: '/manifest.webmanifest', crossOrigin: 'use-credentials' },
];

export const meta: Route.MetaFunction = () => [
  { title: appConfig.name },
  { name: 'description', content: appConfig.description },
];

export function Layout({ children }: { children: ReactNode }) {
  const data = useRouteLoaderData<typeof loader>('root');
  const preferences = data?.preferences ?? defaultPreferences;
  return (
    <html lang="en-IE" {...preferenceAttributes(preferences)}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta
          name="theme-color"
          content={appConfig.themeColour[preferences.theme === 'dark' ? 'dark' : 'light']}
          media={preferences.theme === 'system' ? '(prefers-color-scheme: light)' : undefined}
        />
        {preferences.theme === 'system' && (
          <meta
            name="theme-color"
            content={appConfig.themeColour.dark}
            media="(prefers-color-scheme: dark)"
          />
        )}
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/**
 * Hands every route's server results to the query cache before its screen reads
 * them. These come before the screen rather than around it, so moving between
 * pages does not rebuild everything inside.
 */
function HydrateMatches() {
  return useMatches().map((match) => (
    <HydrationBoundary
      key={match.id}
      state={(match.loaderData as Partial<RouteData> | undefined)?.dehydrated}
    />
  ));
}

function KeepRequestSession() {
  const session = useSession();
  useEffect(() => setRequestSession(session), [session]);
  return null;
}

/** Things that watch the whole app and draw nothing. */
function Watchers() {
  useShortcuts();
  useAccountGuard();
  return null;
}

function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() =>
    typeof document === 'undefined' ? createQueryClient() : browserQueryClient(),
  );
  const data = useRouteLoaderData<typeof loader>('root');
  return (
    <QueryClientProvider client={client}>
      <HydrateMatches />
      <LocaleContext value={data?.site.locale ?? 'en-IE'}>
        <PreferencesProvider initial={data?.preferences ?? defaultPreferences}>
          <ToastProvider>
            <KeepRequestSession />
            <Watchers />
            <ToastPages />
            <Shell>
              <PwaRoot />
              {children}
            </Shell>
            <DevPanel />
          </ToastProvider>
        </PreferencesProvider>
      </LocaleContext>
    </QueryClientProvider>
  );
}

export default function App() {
  return (
    <Providers>
      <Outlet />
    </Providers>
  );
}

export function ErrorBoundary() {
  return (
    <Providers>
      <RouteError />
    </Providers>
  );
}
