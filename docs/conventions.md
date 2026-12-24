# Conventions

How this repository is put together. Read this before adding to it.

## Folders

| Folder             | What lives there                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `src/api`          | The only code that talks to the network: contract, client, queries, gateway                 |
| `src/api/contract` | Zod schemas and the endpoint table. Types, the mock and the OpenAPI file all come from here |
| `src/mock`         | The sample service. Runs on the server only and is never imported by a screen               |
| `src/app`          | Wiring: query cache, route loading, preferences, the shell                                  |
| `src/components`   | Shared interface parts with no knowledge of racks or accounts                               |
| `src/design`       | Tokens, base styles, print styles                                                           |
| `src/features/*`   | One folder per feature: components, hooks, styles, `messages.ts`, tests                     |
| `src/routes`       | Thin route files: load data, set the title, show the feature                                |
| `src/offline`      | IndexedDB, the edit queue, syncing                                                          |
| `src/privacy`      | The privacy guard, shared by the forms and the mock                                         |
| `src/sw`           | The service worker                                                                          |
| `server`           | The production web server                                                                   |

## Data

- A route's `loader` calls `loadOnServer(request, build)`; its `clientLoader` calls `loadInBrowser(build)`. Both take the same function, which lists queries from `src/api/queries.ts`.
- Screens read with `useQuery(queries.something(browserApi, …))`. The result is an `ApiResult`: `data`, `etag`, `savedAt`.
- Screens never call `fetch`. Lint stops you.
- An edit to your rack goes through the hooks in `src/features/my-rack`, which add `If-Match` and queue the edit when offline.
- A problem while loading becomes a `RouteFailure`, shown by the route's `ErrorBoundary` (`RouteError`).

## Interface

- Wording goes in the feature's `messages.ts`, never inline. Counts use `plural()`, dates use the `Time` component.
- Styles are CSS Modules inside `@layer components`, using tokens only: no hex colours, logical properties only.
- No `style` attributes: the content security policy blocks them. Use a `data-` attribute and a CSS rule.
- Prefer container queries. Every named container is on the shell's main area (`main`) or on a component.
- Dialogs and sheets use `Dialog` (a native `<dialog>`). Small menus use the `popover` attribute. The app search is a React Aria combobox: load such widgets only on screens that need them, never on public pages at first load.
- Every control that changes something shows a busy state, reports failure in words, and offers undo where it can.
- Touch targets are at least `var(--target)` (44px) in their smaller direction.

## Tests

- Unit and component tests sit beside the code as `*.test.ts(x)`. End-to-end tests are in `tests/e2e`.
- `npm run check` runs types, lint, styles, formatting and unit tests. `npm run test:e2e` runs the browser tests against a production build.
