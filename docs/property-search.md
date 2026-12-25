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
| Listing pictures, photographed from the 3D scene | `scripts/render-stills.mjs` |
| Speed and 3D measurements | `scripts/measure.mjs` |

Project layouts were traced by hand from the builder's published plans. Positions are close, not surveyed.

## Not finished

- Real listings, and the sources to score them. Flood risk and master plan layers are switched off until data exists.
- Saved searches stay in the browser and show new homes there. No email or WhatsApp alerts are sent.
- Live traffic for commute times.
- Site layouts for My Home Sayuk, Akrida, Vipina and Bhooja: their pages show facts only.
- Video, street view and floor plans where a home has none.
- Speed of the 3D scene on real phones and laptops. It has only been run on a machine without a graphics card.
- The satellite view uses Esri World Imagery. Check Esri's terms before public use.
