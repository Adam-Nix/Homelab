# Design

The subject decides how this looks: server racks, patch panels, cable colours and equipment labels. If a choice below cannot be traced back to one of those, or to someone being able to read and use the page, it should go.

## The picture

A person's server is drawn as a rack. In words it is their homelab ([decision 52](decisions.md)).

- **One app is one unit.** It has a coloured cable tab, a pictogram for its purpose, a name, and a front panel. There are four panels, by what kind of machine the app would be: drive bays for storage and media, ports for networking and smart home, vents for monitoring and development, mesh for the rest. The purpose is also written out, so colour and pattern never carry meaning alone.
- **The lamp means something.** It is lit when there is a note to read. It is not a status light, because we never connect to anyone's server.
- **New apps go in at the top. Hardware sits at the bottom,** where heavy machines go in a real rack, on a lighter faceplate.
- **Empty slots get blank panels,** so that one app still looks like a rack.
- **Opening a unit** pulls it forward on its rails and slides out a drawer: beside the rack when there is room, up from the bottom edge on a phone.

## Colour

Tokens are in `src/design/tokens.css`. `src/design/contrast.test.ts` measures every pairing in both themes, all four finishes and high contrast.

| Token         | Light                           | Dark      | Why                                                                     |
| ------------- | ------------------------------- | --------- | ----------------------------------------------------------------------- |
| `--ground`    | `#d3d8de`                       | `#14171b` | The grey of a network switch, flat. The cables and racks are the colour |
| `--panel`     | `#ffffff`                       | `#22272e` | Long reading and dense lists                                            |
| `--ink`       | `#14171c`                       | `#eef1f5` | Near black and near white, tinted towards the ground                    |
| `--ink-quiet` | `#434a55`                       | `#b9c1cc` | Secondary text. 6.2:1 on grey                                           |
| `--action`    | `#1447d4`                       | `#9db8ff` | The one strong blue: links, main buttons, focus. 5.1:1 on grey          |
| hardware      | `#24262b`, `#363940`, `#454952` | same      | Chassis, faceplate, lit faceplate                                       |

The ground was patch-cable yellow, as the brief asked, until December 2026. The owner found it too strong and chose this grey from four.

What measuring changed: the charcoal chassis vanishes on the dark ground (1.19:1), so racks get a visible outline in dark mode. On hardware the focus colour is the light blue, as the strong one would fail there. It swaps to ink on the beige finish, where light blue would fail.

Cable tabs come in ten colours, all at least 3:1 against every dark faceplate. On beige they get an ink edge instead.

## Type

Archivo, variable, self-hosted and cut down to the weights (400 to 850) and widths (75 to 110) used here. One typeface is enough because its width axis does the work of a second: headings and labels are set narrow and heavy (84% wide, weight 800), like the printed strip on a patch panel; text is set at normal width.

| Token        | Size              | Used for                       |
| ------------ | ----------------- | ------------------------------ |
| `--text-3xl` | 34 to 56px, fluid | Page heading                   |
| `--text-2xl` | 28 to 36px, fluid | Section heading on open ground |
| `--text-xl`  | 24px              | Panel heading                  |
| `--text-l`   | 19px              | Bio, notes, small headings     |
| `--text-m`   | 16px              | Text                           |
| `--text-s`   | 15px              | Dates, hints                   |
| `--text-xs`  | 13px              | Labels on hardware. Never less |

Sizes are in `rem`, so the text-size preference and browser settings both work.

## Space and shape

A 4px grid, steps `--s1` to `--s8`. Metal has 3px corners, controls and panels 6px. Nothing has a soft shadow: panels are flat, and edges are 2px ink lines like the outline of a faceplate.

Everything is left-aligned. Sections differ in shape because their content does: a rack is a column, changes are a dated list, comparison is two columns.

## Layout

| Room        | Layout                                                                  |
| ----------- | ----------------------------------------------------------------------- |
| Phone       | Bar at the bottom, rack at full width, details in a sheet               |
| From 768px  | Rail at the side, rack beside details                                   |
| From 1280px | Labelled rail; rack, details and context side by side                   |
| Very wide   | The person's details join the row as a fourth column. Widths are capped |

Only the shell uses the screen width. Screens respond to the room they are given, through the `main` container.

## Motion

Two movements, both explaining something: a unit slides forward and its drawer slides out (220ms), and a message arrives (140ms). Both are zero when less motion is asked for.

## Pictograms

Drawn for this project in `src/components/Icon.tsx`: a 20px grid, 1.75px strokes, square ends, hard corners, like the symbols engraved on equipment. They are always decoration beside a written name.
