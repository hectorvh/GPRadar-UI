# Release checklist 1.3.0

Not walked through yet. Working tree of `release/1.3.0`.

Setup: GPRadar-API 2.0 run locally, UI dev server with
`VITE_API_URL=http://localhost:8000`. Then the same UI against a 1.1
backend. Browser at 1440 × 900 and 390 × 844, each in light and dark.
Samples: Utility (Mendeley), Void (Mendeley), 400 MHz (gprMax). Wait until
the waking banner has cleared before judging a disabled tab.

## Build

| Step | Result |
| --- | --- |
| `npm ci` | Not run |
| `npm run lint` | OK, no findings |
| `npm test` | Not run |
| `VITE_API_URL=https://api.gpradar.hectorvh.com npm run build` | OK, no warnings. JS 389.13 kB (119.65 kB gzip), CSS 51.57 kB (20.64 kB gzip) |
| `dist/_headers` | `connect-src 'self' https://api.gpradar.hectorvh.com`; theme-script hash `sha256-Pne+ZR3eqdwh5H0ESZhNhyZKBjDhhzNRMNl+zRJzM14=` |

## Checklist

| # | Check | Result | Note |
| --- | --- | --- | --- |
| 1 | Desktop, API 2.0, each of the three samples: tab order is Input, Preprocessing, Detections, Migration, Depth, Pipe location | Not run | 400 MHz (gprMax) is the full pipeline and is the one that can open all six. The two Mendeley samples are images in detector mode: Preprocessing is disabled. |
| 2 | Input shows the scan as uploaded. Preprocessing shows the processed radargram. Detections shows the boxes, the confidence slider and the selection (a box and its row stay in sync) | Not run | On a phone, detections are cards and the slider sits under the radargram. |
| 3 | Depth, desktop and phone: depth axis, 1:1 on when distance is in metres, *Show detections* off until ticked. Disabled tooltip is "Needs the time window (and trace spacing for metres)" when there is no depth axis | Not run | Tools are in the viewer header on desktop and under the radargram on a phone. |
| 4 | Migration, desktop and phone: migrated image, depth axis, 1:1, faint boxes, circle-top and focus markers, the hyperbola note, and the distance table. Disabled without a migrated image, with the server's "migration skipped" warning or "Migration was not run" | Not run | On an image in detector mode the warning is the server's "images are not migrated in detector mode". |
| 5 | Pipe location, desktop and phone: circles on the depth view and the table (position, depths, radius, fit, fitted εr, status). The note under the table is present | Not run | Disabled tooltip is "older API", "Needs εr" / "Needs spacing" / "Needs time window" (combined when several are missing), or "No detection above the confidence threshold has a circle". |
| 6 | Step checkboxes on each sample, desktop and phone: Time zero, Dewow, Background removal, Band-pass, Gain (AGC and SEC, with attenuation, max gain and power). On the gprMax sample, untick one step, run again, and the result follows. *Migrate after detection* is on and can be turned off | Not run | Time zero is off for an image ("not for images"). In detector mode the list is disabled ("switch to Full to choose steps"). SEC shows its three fields and the training warning. |
| 7 | Sidebar, API 2.0: εr / velocity switch (editing one updates the other), antenna offset, and a *sample* badge plus the manifest note on each bundled sample | Not run | On a phone this is the setup sheet from the bottom bar. |
| 8 | Exports: a detection CSV has the circle columns (empty when there is no circle), the PNG is the tab on screen, and a project zip contains `pipes.csv` plus each analysis CSV | Not run | |
| 9 | API 1.1: a sample still runs; Input and Detections work; the page does not break. Step checkboxes disabled with "step choice needs API 2.0". *Migrate after detection* disabled with "migration needs API 2.0". Pipe location disabled with "older API". Migration and Depth stay closed when the response has no migrated image and no depth axis. Metadata is the four original fields | Not run | Desktop and phone. |
| 10 | No horizontal scrolling at 390 px on Home, an analysis (each tab) and a project; no console errors other than a request the check itself forced | Not run | |
| 11 | Live check after deploy: Home loads, one sample opens the six tabs that the live API can fill, and a 1.1-shaped response still shows detections | Not run | Owner does this after deploy. |

## Fixes applied

None yet.

## Other notes (not in the list)

- Judge disabled tabs only after `/health` has answered. While the server
  is waking, the UI treats the API as older than 2.0.
- A project batch does not show the step checkboxes or *Migrate after
  detection*; those B-scans keep the server default.
