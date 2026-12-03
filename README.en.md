# Water Floor Model

[简体中文](README.md) · English

Water Floor Model is an offline tool for planning hydronic underfloor heating. Estimate steady-state room temperatures, heat loss, heating shortfalls, circuit pressure drops, and material quantities. Draw and check pipe layouts in the same workspace.

## Quick start

Use Node.js 18 or later. The build and calculations run offline with the dependencies included in the source tree.

```sh
npm run build
```

Open the generated `index.html` in Microsoft Edge or Google Chrome. Load the five-room example, or start a project by importing a floor plan image, calibrating its scale, and entering your room data. Use JSON export to save the project.

- In the overview, adjust the supply water settings and the temperatures of adjacent spaces.
- In a room tab, edit walls, windows, circuits, and the target temperature. Apply your changes to see their effect on the other rooms.
- In the cost estimate, replace the example unit prices with your own quotes.
- In the layout editor, inspect and edit the reference circuits, run geometry checks, and export SVG, DXF, or JSON. To try automatic routing, load the two-circuit balancing example and inspect the candidate before applying it.

## Example and model limitations

- The five-room example uses the relative geometry, room areas, pipe routes, and thermal inputs of a real apartment. Envelope thermal transmittance, temperatures in adjacent spaces, circuit flow rates, and air changes include estimates. The public source package omits the original drawings, whole-floor screenshots, and quotes. The layout geometry still reflects the original apartment.
- The default case and layout editor share the five circuits in `routing-home.json`. Spacing is 150 mm in the living and dining room, 120 mm in both bedrooms, and 100 mm in the bathroom wet zone. C4 heats the upper part of the large bedroom, enters the wet zone, and returns through a U-shaped run in the dry zone with an equivalent spacing of 300 mm.
- Each operating length includes the full drawn centerline plus 1.2 m for supply and return risers. The heated footprint is estimated on a 20 mm grid using each section's equivalent spacing as the strip width. Cells outside the room or inside obstacles are excluded. Overlapping cells are assigned to the closest pipe. Kitchen transit pipes use their drawn routes with an equivalent spacing of 100 mm. The effect of pipe sleeves on heat output needs to be checked on site.
- In the five-circuit example, changing the room spacing redraws its coils when the slider is released. Manifold connections, transit pipes, wet-zone wall penetrations, and the dry-zone return are retained. The draft updates heated footprints, pipe lengths, and cost. Apply it to refresh temperatures and pressure drops. A failed geometry check leaves the last valid layout in place. For custom plans, set the zone spacing in the layout editor and generate a candidate.
- Full-network routing assigns unspecified manifold ports by zone position and retries different routing orders. Adjacent rectangular zones in a balancing group can shift their partitions and compare lengths including the leaders. The search is bounded and experimental. The five-room drawing contains checked routes through tight corridors and wall penetrations. Its room coils can be redrawn with those connections held fixed.
- Circuit flow rates are model inputs. Heat output and pressure drop depend on those inputs, and the available supply-to-return pressure difference must be measured on site. Use the model to compare options. Verify construction details, materials, and hydraulic conditions separately before installing the system.

## Calculations and checks

```sh
npm run build
npm run calculate
npm run verify
npm run verify-routing
npm run verify-auto
npm run verify-redraw
node verify-drawing.mjs
```

Use `npm run calculate -- path/to/project.json` to run a calculation on your own project. The verification scripts write reports to `reference/`. Generated reports are excluded by `.gitignore`.

## Windows installer

Build the offline page first, then run `./native/build.ps1` in Windows PowerShell. The script uses the Windows .NET Framework C# compiler and writes the installer to `dist/`. The installed app uses Edge or Chrome.

## Source layout

| Files | Purpose |
| --- | --- |
| `project.mjs`, `solver.mjs`, `target.mjs` | Project model, heat balance, and target temperature solver |
| `pressure.mjs`, `lengths.mjs`, `cost-model.mjs` | Pressure drop, pipe length, and cost estimates |
| `routing-*.mjs`, `auto-*.mjs` | Manual layout editing, geometry checks, and automatic routing |
| `routing-home.json`, `home-drawing-model.json` | Five-circuit centerlines, room boundaries, and coil markers |
| `generate-example.mjs`, `sample.json`, `pipe-layout.json` | Build-time generation of the default thermal case and room pipe views |
| `ui/`, `native/`, `vendor/` | Browser interface, Windows launcher, and bundled dependencies |

## License

The project source code is licensed under the **GNU General Public License v3.0 only** (`GPL-3.0-only`) and comes without warranty under the terms of that license. See [LICENSE](LICENSE).

Bundled dependencies retain their own licenses. RBush is under MIT, quickselect is under ISC, and robust-predicates is under the Unlicense. See [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) and the license files in `vendor/`.

When distributing the built HTML or Windows installer through GitHub Releases, provide access to the corresponding source code and build scripts on the same release page. Include `LICENSE` and the third-party notices with the download.
