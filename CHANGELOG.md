# Changelog

## 2.0.0 (Unreleased)

### Changed
- About box: plainer description and one row per open-source part
  (documentation, study pipeline, web app, API, Hugging Face model) with its
  licence. The *Project README* link is gone; the documentation site replaces
  it. The simulated-data credit is on its own line and links gprMax and its
  paper (DOI 10.1016/j.cpc.2016.08.020). The Research prototype and
  Limitations note moved out of the About box; it stays in the side menu.
- Run footer in the right panel: the line above the buttons is replaced by a
  soft blurred fade, so the scrolling content melts into the footer.

## 1.3.0 (2026-12-03)

### Added
- Stage tabs above the radargram, in pipeline order: *Input* (the image as
  uploaded), *Preprocessing* (full pipeline only; shown disabled in detector
  mode) and *Detections* (boxes, confidence slider and selection). Arrow keys,
  Home and End move between them; *Detections* is shown after a run and when
  an analysis opens.
- Metadata in the right panel while a result is shown: prefilled with the
  values the run used, each with its source (*file*, *you* or *default*).
  Changing a value or the mode enables *Re-run with these values*. Each
  changed parameter box has its own reset icon (back to the value of the
  shown run). Reset icons sit on the metadata fields and the SEC numbers
  only, not on checkboxes or the mode and gain toggles; the Reset button is
  gone. A re-run sends the values the user set;
  file and default values are resolved again by the API.
- **+** in the Analyses heading of the side menu (*New analysis*), also in the
  drawer.
- *Full screen* button (two diagonal arrows) in the top bar, right of the
  theme switch, while a result is on screen. Full screen shows only the
  central view: the stage tabs and the active tab's viewer, without the side
  menu, the setup panel and the top bar. *Exit full screen* (top right) or
  Esc leaves it, with the panels as they were. Hidden where the browser
  cannot put an element in full screen (e.g. Safari on iPhone).
- Two run steps in the full pipeline: *Run processing* shows the Input and
  Preprocessing tabs; *Run detection* is enabled after it and shows the
  Detections tab and the table. In the full pipeline the detections come with
  the processed radargram (one request to the API), and *Run detection* shows
  them. Detector only keeps a single *Run detection*. The buttons have no
  step numbers. Ctrl + Enter runs the
  next step; on phones, so does the action bar's run button.
- Home and the analysis screen are separate. Home: banner, example figure and
  samples, with the title, intro and steps in the right panel (desktop and
  tablet). *New analysis*: banner, step 1 and the
  setup panel.
- MPhil banner on the analysis and project screens too; larger logo and text,
  the *Prototype* label on its own line.
- Setup panel in the project window: mode and metadata for the next B-scans
  added to the project, and *Add B-scans*.
- **+** in Samples: add more samples from the GPRadar repository, each with a
  stored result.
- Sample kind "Field data · raw record" (e.g. the USGS Dinner Point Ave
  sample), with its own label and icon.
- *Migration* tab, between Detections and Depth. The migrated image on the
  depth axis, at 1:1 when distance is in metres, with faint detection boxes
  and markers at the circle tops and the migrated foci. A note on how to
  read leftover hyperbolas, and a table of circle top, focus and distance
  (over 0.1 m is marked "check εr"). The tab opens when the API returned a
  migrated image. Otherwise it stays in place, disabled, with the server's
  "migration skipped" warning, or "Migration was not run".
- *Depth* tab. The processed image with a depth axis. 1:1 scale is on when
  the x axis is metres; *Show detections* is off. Disabled, with "Needs the
  time window (and trace spacing for metres)", when the run has no depth
  axis. The caption gives the velocity and the εr it implies.
- *Pipe location* tab, last. Fitted circles on the depth view, and a table
  of position, top and centre depth, radius, fit, fitted εr and status.
  Disabled on an older API ("older API"), when εr, spacing or the time
  window is missing, or when no detection above the threshold has a circle.
- Step checkboxes under the processing mode: Time zero, Dewow, Background
  removal, Band-pass, and Gain (SEC or AGC; SEC asks for attenuation, max
  gain and power). They live in the right panel only (phones: the setup
  sheet), not under the stage tabs. On by default. The gain starts at the
  API's default for the input. A choice other than the server default is
  sent to API 2.0. On 1.1 the list is disabled ("step
  choice needs API 2.0"). Detector only hides the processing steps; its hint
  says to use the Full pipeline for raw files (the warning box is gone).
  Time zero is off for an image.
- Outputs: two checkboxes after the metadata, Depth and migration and Pipe
  estimation (on by default), replace Migrate after detection; unticking
  hides their tabs and results. Depth on omits `migrate`, so the server
  default and a stored sample still match; depth off sends `migrate=false`.
  An image in detector mode, and API 1.1, keep the depth axis but do not
  send migration. Hidden for a project batch. Pipe estimation changes
  nothing in the request. A saved analysis keeps the two choices.
- Metadata on API 2.0: a switch between permittivity εr and velocity (edit
  one, the other is derived) and the antenna offset (Tx–Rx, metres). A
  bundled sample's values show a *sample* badge, and its note from the
  manifest. On 1.1 the form keeps the four original fields.
- Exports include the circles. The CSV adds εr, the antenna offset, the
  circle (position, depths, radius, fit, fitted εr, status), the steps that
  ran, the gain method (and the SEC values when SEC was used), whether
  migration ran, and the migrated focus. Empty cells when a detection has
  no circle. The annotated PNG is the tab on screen, with that tab's axes
  and overlay. A project zip adds `pipes.csv` (every circle, with the
  analysis name) beside each analysis CSV.

### Changed
- Picking a sample shows its stored result at once (API 2.1); edit the setup
  to run it again. With an older API, or if the stored result cannot be
  fetched, the sample is selected like an upload and runs with the Run buttons.
- More space at the edges, on one 8 px scale (`--page-x`, `--section-gap`,
  `--card-pad`, `--panel-x` in base.css): 32 px page margins on desktop,
  24 px on tablets, 16 px on phones; 24 px between blocks; wider padding in
  the side panels, with 40 px above their first line (`--panel-top`). The banner sits outside the Home card, in the same place
  and width as on the other screens.
- Home has no upload area; the sample cards are at the end of the page.
  *New analysis* (side menu) opens the analysis screen.
- *Re-run with these values* is replaced by the Run buttons in the setup
  panel, which re-run the same input at any time. The Run buttons read
  *Run processing* and *Run detection*, without step numbers.
- Step 1 (input) is hidden once a run starts: the results sit under the
  banner, and steps 2 and 3 re-run the same input.
- Projects and Analyses headings in the side menu show a counter like
  Samples; no counter is shown at 0.
- Running a bundled sample no longer saves it as an analysis; the sample
  stays highlighted in the side menu. A re-run with an edited mode or
  metadata is saved as "<sample name> (edited)". Samples added to a project
  and analyses saved before are unchanged.
- The setup panel stays open while a result is shown (it used to hide).
- On phones the setup sheet opens from the action bar while a result is shown,
  with Re-run.
- The Raw / Processed switch is replaced by the stage tabs.
- Run notes appear below the radargram and the detections table instead of
  above them.
- The right panel toggle is also on the home screen.
- Phones: bottom navigation (Home, Samples, Projects, Analyses) instead of
  the side menu drawer.
- The default gain follows the API: with API 2.2, SEC for raw records
  (gprMax, field data) and AGC for images; AGC on older APIs. A new setup,
  a picked sample and an analysis saved without steps start with it; a new
  upload resets it unless you picked one. A saved analysis keeps the gain
  it ran with. Only a gain other than the default is sent (`gain_method=agc`
  for a raw record on 2.2), so a sample run with its default setup still
  gets the stored result.
- SEC is left of AGC in the gain toggle. The SEC note under the gain ("The
  detector was trained on AGC-style images…") is gone.
- The Run buttons stay at the bottom of the right panel and of the phone
  setup sheet while the rest scrolls, including when Detector only leaves
  the panel short; *Run info* is above them. Each changed parameter box has
  its own reset icon (back to the value of the shown run). Reset icons sit
  on the metadata fields and the SEC numbers only, not on checkboxes or the
  mode and gain toggles; the Reset button is gone.
- A blank SEC field is sent as the API's value (2 dB/m, 60 dB, power 1),
  not as 0.
- Metadata ranges match GPRadar-API (`app/axes.py`): frequency 10–3000 MHz,
  time window 1–5000 ns, trace spacing 0.001–5 m, velocity 0.01–0.3 m/ns
  (the UI used to accept values the API then rejected).

## 1.2.1 (2026-12-03)

### Added
- MPhil prototype banner at the top of the home screen, with the TU Dublin
  logo (light and dark versions, one shown per theme).

### Changed
- Home title: "Detect buried objects in GPR scans".
- Upload (step 1) and the sample cards moved above the example figure.

## 1.2.0 (2026-11-20)

### Added
- Projects and analyses (in the browser, IndexedDB). An analysis is one
  B-scan run; a project is a collection of analyses. Side menu sections:
  Samples, Projects (the open project lists its analyses), Analyses
  (independent ones).
- Project window with *New analysis* and *Download project (.zip)*. A
  project's New analysis takes one or more B-scans (files)
  that all run with the same setup (mode and metadata), one after another,
  and land in the project window; the queue starts by itself, with Pause /
  Resume and Retry failed. Each analysis downloads as CSV / annotated PNG,
  the project as a zip (CSV and PNG per analysis + `summary.csv`). Uses
  `fflate`.
- Top bar shows *Project / analysis* for an analysis inside a project.
- **+** in the Projects heading creates a project.
- Options menus (… on hover, ⌄ next to the title): Pin, Rename, Move to
  project… / Make independent (analyses), Download project (.zip), Export,
  Share (needs an account), Archive, Delete, with P / R / M / A / D keys.
  Deleting a project can keep its analyses as independent ones.
- Mini icons for samples, analyses and projects, drawn from the logo.
- Home screen figure from the GPRadar repo (hand labels vs detections on
  real Mendeley scans) instead of the drawn illustration; the logo goes home.
- Detector accuracy in the disclaimer in plain numbers ("In tests it found
  about 90% of buried utilities and 50% of voids"), with a * pointing to the
  test details under Limitations.
- Rename the analysis by clicking its title in the top bar; the name is used
  for export file names. *New analysis* resets it.
- *Sign in* button at the bottom of the side menu, opening a dialog with
  Log in, Sign up (email + password or Google) and Continue as guest. The
  account functions in `src/lib/auth.ts` are placeholders until a backend
  exists.
- About dialog behind the info button with the licences, source links and
  data credits.
- *Samples*, *Projects* and *Analyses* sections in the side menu can be opened or
  hidden; the state is remembered.
- Settings dialog (⚙ next to Sign in): View samples, which processing modes
  are offered (Full pipeline, Detector only; at least one stays on), and a
  GitHub-style Danger Zone with Delete account (type-to-confirm; disabled
  for guests; placeholder until accounts exist). Saved in the browser.
- New logo, option E (*Detection*): a hyperbola inside viewfinder brackets,
  no background, dark in light mode and light in dark mode. Used for the favicon (which
  follows the browser theme), home-screen icons, the in-app logo and a
  1200 × 630 social-preview image (`og-image.png`). The eight options that
  were compared are kept in `design/brand/logo-options.html`.
- `site.webmanifest`, Apple touch icon, `theme-color` and Open Graph /
  Twitter tags, so shared links show a title, description and image.
- First screen (`EmptyState`): what the tool does, sample cards that run on
  click, upload with drag-and-drop, and a three-step guide.
- Run button inside the viewer once an input is chosen.
- <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> runs detection (no label on
  the Run button).
- Loading skeletons while samples load; spinner in the viewer during a run.
- Phones: the page scrolls to the result when a run finishes.

### Changed
- Step 1 (Input B-Scan) moved from the right panel to the main column
  (Home, above the viewer, and a project's New analysis); the right panel
  keeps steps 2 and 3 and is hidden in the project window and once a result
  is shown.
- A project's New analysis takes files only (no samples).
- Side menu header: *by hectorvh* (GitHub) under the name, as on the live
  site. Main button *New analysis* (Home, single B-scan).
- Sample cards on Home have no arrows.
- Short texts (hints, labels, empty states, short messages) no longer end
  with a full stop; longer paragraphs keep it.
- Disclaimer: removed "Not for excavation or engineering decisions".
- Step 1 labels: *1 · Input B-Scan*, *Drop or browse*,
  *Raw (.out, .h5) or PNG / JPG*.
- Sample names: Utility (Mendeley), Void (Mendeley), 400 MHz (gprMax) (set
  in GPRadar-API `app/samples/manifest.json`).
- The page footer is gone; its content is in the About dialog.
- No sample buttons in the input panel.
- Side menu: short citations (full text on hover), data type under each
  sample, accent bar on the active sample, search only with six or more
  samples, shorter disclaimer with expandable *Limitations*.
- Top bar shows the logo when the side menu is hidden; buttons have tooltips.
- Phones (≤ 820 px): order is top bar, results, input panel; the side
  menu starts closed; the input panel is hidden on the first screen, which
  already has samples and upload.

### Fixed
- Disclaimer: corrected the training data. The shipped model was trained on
  real Mendeley scans only (not gprMax + Mendeley).
- Phones: the confidence slider no longer overflows the viewer.

## 1.1.0

- First public version: samples, upload, Full pipeline / Detector only,
  metadata, viewer with axes, detections table, CSV and annotated PNG export,
  light/dark theme, resizable side panels.
