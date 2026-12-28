# Accessibility checks for a person to run

**Nobody has done these yet.** Automated checks and scripted keyboard tests run on every change, but they find only part of what goes wrong. These steps cover the rest. Write down what you find, even if you are not sure it counts.

Allow about an hour for each screen reader. The first time through, use the one you know best.

## Setting up

1. Run the app with its sample people (see the README) and open <http://localhost:3000>.
2. Sign in from the sign-in page with one of the sample people it lists. Use a private window, so an earlier visit does not get in the way.
3. To test from a phone, the site has to be on HTTPS or installing and offline will not work. Use a tunnel or reverse proxy you trust.

| Screen reader | Use with          | Start and stop                     | Next heading                  | Read from here                        |
| ------------- | ----------------- | ---------------------------------- | ----------------------------- | ------------------------------------- |
| NVDA          | Firefox or Chrome | `Ctrl+Alt+N`, `Insert+Q`           | `H`                           | `Insert+Down`                         |
| VoiceOver     | Safari on a Mac   | `Cmd+F5`                           | `Ctrl+Option+Cmd+H`           | `Ctrl+Option+A`                       |
| VoiceOver     | Safari on iPhone  | Settings, Accessibility, VoiceOver | Rotor to Headings, swipe down | Two-finger swipe down                 |
| TalkBack      | Chrome on Android | Hold both volume keys              | Reading controls, Headings    | Three-finger tap, Read from next item |

## With each screen reader

### 1. A homelab

Open `/@ada`.

- [ ] The page title and main heading say whose homelab it is
- [ ] The homelab is a list with a name and the right number of items
- [ ] Each unit reads as something like "Jellyfin, media, 1 of 9, has a note, button, collapsed"
- [ ] Rails, vents, lamps and bays are silent
- [ ] Opening a unit says it expanded, and its details are the next thing you reach
- [ ] Closing it puts you back on the same unit
- [ ] On a phone the details open as a dialog, and swiping cannot leave it

### 2. Moving between pages

- [ ] Following a link says the new page's heading, once
- [ ] The skip link works as the first stop on every page
- [ ] Back returns to a sensible place

### 3. Changing your homelab

Open "My homelab" as a sample person.

- [ ] Press "Change order" first. Move down says the new position, such as "Jellyfin, now 2 of 9", and you stay on the button
- [ ] Taking an app out is announced, and Undo and the question about why can be reached without searching
- [ ] Ignoring the question causes no trouble
- [ ] The character count for a note is not read on every key

### 4. Adding an app

- [ ] The search box says it is a combo box, and how many matches there are as you type
- [ ] Arrow keys read each match with its purpose, and say when it is already in your homelab
- [ ] With no match, typing it in yourself is offered and reachable

### 5. Import from Docker Compose

- [ ] The promise about privacy is read before or with the text box
- [ ] After reading the file, you are told how many apps were found
- [ ] Each checkbox names its app
- [ ] A broken file gives an error you hear without looking for it

### 6. Explore, app pages and the roundup

- [ ] Changing a filter says the new number of results, once, without moving you
- [ ] "Show more" takes you to the first new result
- [ ] Every chart's numbers can be read as text
- [ ] "Not enough data yet" makes sense on its own

### 7. Forms

Try signing up with a handle that is taken, then with an address that is not an e-mail address.

- [ ] Each error is read with its field
- [ ] What you typed is still there
- [ ] In a long form, the summary takes focus and its links go to the fields

### 8. Offline

Turn the network off, change your homelab, then turn it on again.

- [ ] You are told the change is waiting, and later that it was sent
- [ ] A saved copy says that it is one

## Without a screen reader

- [ ] **Keyboard only:** sign up, add three apps, reorder them and share the homelab without touching a mouse
- [ ] **Voice Control or Voice Access:** say "click Follow" and "click Move down". What you see is what you can say
- [ ] **Switch control:** reach Undo without going through the whole page
- [ ] **Windows High Contrast:** try a light and a dark theme. The open unit, focus and selected filters are all visible
- [ ] **Browser zoom at 400%** on a laptop: no sideways scrolling, and nothing covers what you are using
- [ ] **Largest text in the phone's own settings:** labels in the bottom bar still fit
- [ ] **On a phone, one hand:** everything needed often is within reach of your thumb, and the keyboard never covers the field you are typing in
- [ ] **On an iPhone, in the browser and as an installed app:** open an app in your homelab, write a note with the keyboard open, scroll the sheet, and swipe back. Nothing jumps, and the notch and home bar cover nothing
- [ ] **Bright sunlight**, outside: the homelab and its labels can be read

## People first

The most useful check is watching two or three disabled people who run a homelab use it for half an hour, paid, with no help from you. Ask them to show you something they would really do.

## Writing it down

For each problem note the page, what you used (with versions), what you did, what you expected and what happened. When a round is finished, add the date and result to the accessibility page in `src/features/pages`, and only then change what it says has been tested.
