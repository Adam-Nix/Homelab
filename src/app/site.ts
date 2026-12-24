import { useRouteLoaderData } from 'react-router';

export interface Site {
  /** True while the sample service is answering. */
  mock: boolean;
  /** Public address, for links that leave the site. */
  origin: string;
  locale: string;
  /** When the server made this page. Old means it came from a saved copy. */
  renderedAt: string;
}

const fallback: Site = { mock: false, origin: '', locale: 'en-IE', renderedAt: '' };

export function useSite(): Site {
  const root = useRouteLoaderData<{ site: Site }>('root');
  return root?.site ?? fallback;
}
