# Design notes

How the three skills in `.agents/skills/` shaped this app.

## What kind of surface this is

A working tool: someone looks up a parcel, reads its details, moves on. In impeccable's
terms that is **Operate** mode, where the interface should get out of the way. So the
choices are quiet ones: familiar controls, one type family, restrained colour, short
transitions, and the map as the only large thing on screen.

taste-skill is written for marketing websites, and most of it (hero sections, page
plans, photographs) does not apply to a map tool. Its general rules do: one system for
buttons, cards and radii; visible hover, press and focus states; 44 px touch targets;
readable contrast; no violet; plain copy; nothing invented.

## Tokens (`src/styles.css`)

| Token | Value | Used for |
| --- | --- | --- |
| Type | IBM Plex Sans, self-hosted, 400 to 700 | Everything. Sizes 12, 13, 14 and 17 px |
| Surface | `#fcfbf8`, `#f2f0ea`, `#e7e3d9` | Panels; fields and hover; pressed |
| Ink | `#1c211e`, `#454e49`, `#5f6964` | Text; secondary; hints (5:1 or better on the surfaces) |
| Accent | `#c2410c` | Focus rings and text buttons. On the map, the picked parcel is `#ff5a1f` |
| Radius | 14 px cards, 9 px controls | |
| Elevation | One soft shadow, no border | Everything that floats over the map |

Numbers use tabular figures. Selection colour, caret, focus ring, the option list's
scrollbar and MapLibre's own controls are themed from the same tokens.

Selected states (basemap, 3D) are dark ink, not the accent, so orange keeps one meaning:
the parcel you picked.

## Parcel colours

| | Streets | Satellite |
| --- | --- | --- |
| Parcels in view | grey-green `#56635d` | white with a dark casing |
| Chosen village or mandal | teal `#0f766e` outline and a light tint | yellow `#ffd23f` |
| Picked parcel | orange `#ff5a1f` fill and outline, white casing | same |

Teal was chosen for the streets map because orange and yellow there already mean roads.
The colour key in the panel shows the same three colours and follows the basemap.

## Layout

- **Wide screens:** the map fills the window. The panel (search, filters, summary, key)
  floats top left; basemap buttons top right; zoom buttons bottom right. Parcel details
  open in a popup anchored to the parcel, on whichever side keeps it fully visible.
- **Phones:** the panel spans the top and folds to its header once a place or parcel is
  chosen. Details open in a sheet from the bottom, and the map keeps the parcel in the
  strip between the two.

## Motion (Emil Kowalski's rules)

Each animation had to pass "should this animate at all?" first.

| Element | Motion | Why |
| --- | --- | --- |
| Buttons | `scale(0.97)` on press, 140 ms | Feedback |
| Popup card | Fades and grows from 96%, from the point it is anchored to, 180 ms | Shows where it came from |
| Details sheet (phones) | Slides up from the bottom edge, 320 ms, drawer curve | Shows where it came from |
| Option list | Fade and 4 px drop, 130 ms | Opened often, so barely there |
| Map, after a click in a tight corner | Eases the parcel to the open area, 500 ms | Makes room for the card |
| Status line | Fade and 6 px rise, 220 ms in, 150 ms out | State change; exit faster than enter |
| Filter panel body | Fades in when shown; hides at once | No height animation |
| Camera | MapLibre fly-to on a filter choice | Shows where the place is |

All use `cubic-bezier(0.23, 1, 0.32, 1)` (the sheet uses the drawer curve
`cubic-bezier(0.32, 0.72, 0, 1)`), animate only `transform` and `opacity`, and are
CSS transitions (no motion library is needed for these). Hover styles are limited to
devices that can hover. With reduced motion on, movement is removed and fades stay;
MapLibre skips its camera animations by itself.

Typing in a filter, arrow keys and Enter change the list instantly: keyboard actions are
not animated.

## Deliberately left out

- Glass or blur on the panels: they are solid, so text stays readable over any imagery.
- A sliding highlight on the basemap switch, page-load choreography, and bounce.
- Terrain relief in 3D: it rendered blank in testing, and Telangana's parcels gain
  little from it.

## Visual refresh (November 2026)

- **Basemap:** streets now use OpenFreeMap *Positron*, a quiet grey map, so the parcel
  outlines carry the colour. 3D adds extruded buildings over it.
- **Palette:** cool neutral surfaces (`#ffffff`, `#f5f7f9`, `#eaeef2`), slate ink
  (`#101828`, `#475467`, `#667085`), deep teal brand `#0e7c6b` for the chosen place and
  primary actions, orange `#f2561d` reserved for the picked parcel.
- **Panel:** branded header; a large search field; the four filters as numbered steps
  that turn teal once chosen; a place summary with a District › Mandal › Village trail,
  a scope tag and stat tiles; colour key and Reset in a footer.
- **Parcel card:** survey number as the headline, the place on one line, area as a
  highlighted figure with acres–guntas, hectares and square metres beneath, the centre
  point with a copy button, then Zoom and Google Maps actions.
- **Toolbar and status:** basemap and 3D in one toolbar; the status pill carries an icon
  (spinner while loading, warning on errors).
- **Phones:** stat tiles and colour key are hidden to keep the map visible; the status
  pill sits left of the zoom buttons; the details sheet has a grab handle.
