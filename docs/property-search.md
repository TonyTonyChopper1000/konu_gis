# How the property search is built

## Rules the design follows

- **Colour.** White and light sky blue, navy text, one clear blue for links and active filters. KONU crimson only on the
  logo, the main button and the picked pin. No cream, tan or orange. Tokens are at the top of `src/app/(site)/globals.css`.
- **Type.** Anek Latin for headings and prices, IBM Plex Sans for the rest. Sentence case. Numbers line up.
- **The door.** The doorway in the logo's N is the pin's mark. It opens when you point at the home.
- **One main action per screen**, two levels of shadow, touch targets of 44 px, light and dark.
- **Motion explains a change.** Controls 150 to 250 ms, panels 300 to 450 ms, fly-in under 1.8 s, always interruptible,
  and off when the device asks for less motion.

## Rules the data follows

- A score has a value, a method, a source and a date, or it says "Not enough data yet".
- No invented reviews, view counts, urgency or RERA numbers. Demo homes are flagged in the database and on screen.
- Real projects come first. Homes appear only under Buy or Rent, under a note that they are made up.
- A legal fact is "on government record", "stated by the builder", "does not match" or "not found". We never call a project
  clear or safe, and the eight checks nobody has done say "not checked".
- A pin needs proof: the filed survey number found in the filed village, or a filed point inside the filed mandal.
  Otherwise the project has no pin and is found by name or number.
- RERA's boundary notes name private neighbours, so `build-rera.py` drops them. No owner names are stored.
- No tool here gets around a CAPTCHA or a login.
- Area always names its kind (carpet, built-up, super built-up, land).
- Loan, stamp duty and registration rates come from one table with the date they apply from.
- Travel times are straight-line estimates and say so.

## Where things are

| Part | Place |
| --- | --- |
| Search state to and from the address | `src/lib/search-params.ts` |
| Search query, tables, row security | `src/lib/db/`, `supabase/migrations/` |
| Map behind an interface, so the library can be swapped | `src/lib/map/provider.ts`, `maplibre.ts` |
| Sun position and hours of direct sun | `src/lib/scene/sun.ts` |
| 3D scene, built in code | `src/components/scene/` |
| Real projects and their layouts | `data/projects.json`, made by `scripts/build-projects.mjs` |
| RERA register, matched to survey parcels | `data/rera.json`, made by `scripts/build-rera.py` |
| One record per project from both files | `src/lib/register.ts`, table `projects` |
| Legal rows and the eight checks | `src/lib/legal.ts`, `src/components/property/LegalRecord.tsx` |
| Listing pictures, photographed from the 3D scene | `scripts/render-stills.mjs` |
| Speed and 3D measurements | `scripts/measure.mjs` |

Project layouts were traced by hand from the builder's published plans. Positions are close, not surveyed.

## Not finished

- Real listings, and the sources to score them. Flood risk and master plan layers are switched off until data exists.
- Saved searches stay in the browser and show new homes there. No email or WhatsApp alerts are sent.
- Live traffic for commute times.
- Owners, encumbrances, prohibited land, RERA certificates and court cases, for the reasons on `/sources`.
- RERA projects missing from its public map. Most of the builder's own RERA numbers are among them.
- Site layouts for five My Home projects whose plans are unclear or do not show north.
- Video, street view and floor plans where a home has none.
- Speed of the 3D scene on real phones and laptops. It has only been run on a machine without a graphics card.
- The satellite view uses Esri World Imagery. Check Esri's terms before public use.
