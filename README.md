# Homelab

See what people run at home, and what they gave up on.

People list the apps on their home server, and the app draws them as a server rack. Browse other homelabs, compare them with yours, save things to try, and find out why someone stopped using what you were about to install. It never connects to anyone's server.

This repository holds the site and the service behind it, which keeps accounts and homelabs in PostgreSQL. For trying things out there is also a practice mode with made-up people, which needs no database.

## Run it

You need [Node.js](https://nodejs.org) 22.22 or newer. The commands are the same on Windows, macOS and Linux.

```bash
npm ci
```

```bash
npm run dev
```

Open <http://localhost:5173>. To sign in, choose one of the sample people on the sign-in page. Everything you change is forgotten when the server restarts.

To run the finished build, which is the only way to try installing and offline use:

```bash
npm run build
```

```bash
npm start
```

Then open <http://localhost:3000>.

### With Docker

```bash
docker compose up --build
```

It listens on <http://localhost:3000>, only from the same machine. To share it, put a reverse proxy with HTTPS in front, and set `SITE_ORIGIN` and `TRUST_PROXY` as described in `.env.example`.

That is practice mode. To run it for real on a home server, with accounts that are saved, see [Running it on TrueNAS](docs/deploy-truenas.md). To run the service on your own computer, see [The service behind the site](docs/backend-handoff.md#run-it-on-your-own-computer).

## Check it

| Command                     | What it does                                                        |
| --------------------------- | ------------------------------------------------------------------- |
| `npm run check`             | Types, linting, formatting and unit tests                           |
| `npm run test:e2e`          | Browser tests against the finished build. Run `npm run build` first |
| `npm run test:service`      | Tests of the service, against a real PostgreSQL                     |
| `npm run budget:size`       | Fails if a public page sends too much JavaScript                    |
| `npm run budget:lighthouse` | Speed, accessibility and best-practice scores                       |
| `npm run screenshots`       | Takes the pictures in `docs/screenshots` from a running server      |
| `npm run openapi`           | Rewrites `docs/openapi.json` after a change to the contract         |

The first time you run browser tests, install the browsers with `npx playwright install`. They use Chromium unless you set `BROWSERS=chromium,firefox,webkit`.

## Find your way around

| Folder             | Holds                                                                            |
| ------------------ | -------------------------------------------------------------------------------- |
| `src/routes`       | One thin file per page: what it loads, its title, its error page                 |
| `src/features`     | Everything about one part of the product: screens, wording, styles and tests     |
| `src/components`   | Buttons, fields, dialogs and other shared parts                                  |
| `src/design`       | Colours, type and spacing, with a test that checks every colour pair             |
| `src/api/contract` | Every message between the app and the service. Types, mock and OpenAPI follow it |
| `src/mock`         | The practice service and its sample people                                       |
| `src/offline`      | Changes made without a connection, and how they are sent later                   |
| `src/sw`           | The service worker                                                               |
| `server`           | The small web server that ships with the app                                     |
| `service`          | Accounts, homelabs and everything else that is saved                             |
| `src/rules`        | Rules the service and the practice service share                                 |
| `deploy`           | Files for running it on a home server                                            |

The name of the product is in `src/app.config.ts` and nowhere else.

## Read more

- [Status](docs/status.md): what is done, what is left and what to do next
- [Design](docs/design.md) and [conventions](docs/conventions.md)
- [Decisions](docs/decisions.md) and why they were made
- [The service behind the site](docs/backend-handoff.md), with its [OpenAPI file](docs/openapi.json) and [database](service/migrations)
- [Offline and updates](docs/service-worker.md)
- [Accessibility checks for a person to run](docs/accessibility-manual-tests.md)
- [Lighthouse reports](docs/reports/lighthouse), all 100 on the last run
- [Reviews](docs/reviews) and [ideas](docs/ideas.md)

The font is [Archivo](https://github.com/Omnibus-Type/Archivo), under the SIL Open Font License (`public/fonts/OFL.txt`).
