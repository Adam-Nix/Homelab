import type { Category } from '~/api/contract/catalogue';
import type { ExploreQuery, HardwareKind, SetupSize } from '~/api/contract/racks';
import { categoryNames, hardwareNames, sizeNames } from '~/messages/vocabulary';

/** What Explore can be narrowed by. All of it lives in the address. */
export type Filters = Pick<ExploreQuery, 'q' | 'app' | 'hardware' | 'size' | 'purpose'>;
export type FilterName = keyof Filters;

export const filterNames = ['q', 'app', 'hardware', 'size', 'purpose'] as const;

// The name tables list every choice in the contract, so their keys are exactly those choices.
export const hardwareKinds = Object.keys(hardwareNames) as HardwareKind[];
export const setupSizes = Object.keys(sizeNames) as SetupSize[];
export const purposes = Object.keys(categoryNames) as Category[];

const slug = /^[a-z0-9][a-z0-9-]{0,63}$/;
const oneOf = <T extends string>(value: string, choices: readonly T[]) =>
  choices.find((choice) => choice === value);

/** Anyone can type an address, so what the service would refuse is left out. */
export function readFilters(search: URLSearchParams): Filters {
  const text = (name: FilterName) => search.get(name)?.trim() ?? '';
  const q = text('q').slice(0, 80);
  const app = text('app');
  const hardware = oneOf(text('hardware'), hardwareKinds);
  const size = oneOf(text('size'), setupSizes);
  const purpose = oneOf(text('purpose'), purposes);
  return {
    ...(q && { q }),
    ...(slug.test(app) && { app }),
    ...(hardware && { hardware }),
    ...(size && { size }),
    ...(purpose && { purpose }),
  };
}

/** The query string for these filters, without the "?". Empty ones are left out. */
export function toSearch(filters: Filters) {
  const search = new URLSearchParams();
  for (const name of filterNames) {
    const value = filters[name];
    if (value) search.set(name, value);
  }
  return search.toString();
}

export const without = (filters: Filters, name: FilterName): Filters =>
  Object.fromEntries(Object.entries(filters).filter(([key]) => key !== name));

export const explorePath = (filters: Filters) => {
  const search = toSearch(filters);
  return search ? `/explore?${search}` : '/explore';
};

/** The address of a page further down the list, for when "Show more" cannot run. */
export const pagePath = (filters: Filters, cursor: string) =>
  `/explore?${new URLSearchParams([...new URLSearchParams(toSearch(filters)), ['cursor', cursor]]).toString()}`;

export const activeFilters = (filters: Filters) => filterNames.filter((name) => filters[name]);

/** The one to suggest removing when nothing matches: typed words first, then the narrowest choices. */
export const loosest = (filters: Filters) =>
  (['q', 'app', 'size', 'hardware', 'purpose'] as const).find((name) => filters[name]);
