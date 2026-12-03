import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActionBar } from './components/ActionBar'
import { AddSamplesDialog } from './components/AddSamplesDialog'
import { AuthDialog } from './components/AuthDialog'
import { BottomNav, type NavItemId } from './components/BottomNav'
import { BottomSheet } from './components/BottomSheet'
import { PipeLocation } from './components/CircleOverlay'
import { DetectionCards, PipeCards } from './components/DetectionCards'
import { DetectionsTable } from './components/DetectionsTable'
import { Dialog } from './components/Dialog'
import { Drawer } from './components/Drawer'
import { EmptyState } from './components/EmptyState'
import { RunButtons } from './components/RunButtons'
import { HomePanel } from './components/HomePanel'
import { PrototypeBanner } from './components/MphilIntro'
import { AnalysisIcon, ArchiveIcon, DownloadIcon, ExitFullscreenIcon, MoveIcon, PencilIcon, PinIcon, ShareIcon, TrashIcon } from './components/icons'
import { InfoDialog } from './components/InfoDialog'
import { NavPage } from './components/NavPage'
import { InputPanel, SetupFields } from './components/InputPanel'
import { ItemMenu, type MenuItem } from './components/ItemMenu'
import { LeftNav, type NavSectionId } from './components/LeftNav'
import { AnalysesNav, ProjectsNav } from './components/LibraryNav'
import { MoveDialog } from './components/MoveDialog'
import { NewAnalysisView, type DraftItem } from './components/NewAnalysisView'
import { ProjectView } from './components/ProjectView'
import { ResizeHandle } from './components/ResizeHandle'
import { SettingsDialog } from './components/SettingsDialog'
import { ResultNotes } from './components/ResultNotes'
import { StatusBanner } from './components/StatusBanner'
import { TopBar } from './components/TopBar'
import { UploadDrop } from './components/UploadDrop'
import { migrationChoice, migrationTabTitle } from './components/MigrationView'
import { PipeTable, pipeTabReason } from './components/PipeTable'
import { MigrationTabProvider, PipeTabProvider, type Stage } from './components/StageTabs'
import { StepsProvider, type StepsControl } from './components/StepChecklist'
import { Viewer } from './components/Viewer'
import { useBackend, useSamples } from './hooks/useBackend'
import { defaultGain, processingFields, sampleResult } from './lib/api'
import { useBatch, type QueueItem } from './hooks/useBatch'
import { useFullscreen } from './hooks/useFullscreen'
import { useBreakpoint } from './hooks/useBreakpoint'
import { useLibrary } from './hooks/useLibrary'
import { usePanels } from './hooks/usePanels'
import { useRun } from './hooks/useRun'
import { useSettings } from './hooks/useSettings'
import { useTheme } from './hooks/useTheme'
import { currentAccount } from './lib/auth'
import { TABLET_PANEL_W } from './lib/breakpoints'
import { csvContext, detectionsToCsv, downloadBlob, exportFilename } from './lib/csv'
import { THRESHOLD_DEFAULT, filterByThreshold } from './lib/detections'
import { annotatedPng } from './lib/exportPng'
import { analysesOf, editedSampleName, independentAnalyses, newId, nextName, sameSteps, savedOutputs, singleRunOutcome, type Analysis, type Project, type RunSetup } from './lib/library'
import { holdsDepth, holdsPipes, nextStep, type RunSteps } from './lib/runSteps'
import {
  EMPTY_META,
  metaChanged,
  parseMetadata,
  sampleMeta,
  shownMeta,
  userMeta,
  type MetaStrings,
  type PairField,
  type ShownMeta,
} from './lib/metadata'
import { SHOW_MPHIL_BANNER } from './lib/mphil'
import { projectZip } from './lib/projectZip'
import { allowedMode, bindRemoveAddedSample, isCatalogSample, listedSamples, withAddedSample, withoutAddedSample } from './lib/settings'
import { kindLabel, sourceKind, sourceTitle, type Source } from './lib/source'
import { copyStepChoice, METADATA_FIELDS, type Detection, type GainMethod, type InputKind, type MetadataField, type Mode, type OutputChoice, type RunResponse, type Sample, type StepChoice } from './lib/types'
import { validateFile } from './lib/validate'

type Selection = { runId: string; id: number; from: 'box' | 'row' }
/** Where the gain method of the setup comes from (see gainFrom in App). */
type GainFrom = 'default' | 'user' | 'saved'
/** Key of a library item: "p:<project id>" or "a:<analysis id>". */
type ItemKey = string

/** Both output views off, until a run reveals the ones the user ticked. */
const DEFAULT_OUTPUTS: OutputChoice = { depth: false, pipes: false }

/** Run button tooltip over a sample's stored result whose setup is unchanged (API 2.1). */
const STORED_TITLE = 'This is the stored result for this setup: change the mode, a step or a value to run again'

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme()
  const panels = usePanels()
  const backend = useBackend()
  const ready = backend.status === 'ok'
  const samples = useSamples(ready)
  const lib = useLibrary()
  const { settings, update: updateSettings } = useSettings()
  // Home cards (inside EmptyState) remove an added sample through this.
  useEffect(() => {
    bindRemoveAddedSample((id) => updateSettings(withoutAddedSample(settings, id)))
    return () => bindRemoveAddedSample(null)
  }, [settings, updateSettings])
  const bp = useBreakpoint()
  const phone = bp === 'phone'
  const desktop = bp === 'desktop'

  // Set further down (they need the page state); called when runs finish.
  const onRunDone = useRef<((r: RunResponse) => void) | null>(null)
  const run = useRun(
    ready,
    useCallback((r: RunResponse) => onRunDone.current?.(r), []),
  )
  const onBatchDone = useRef<((item: QueueItem, r: RunResponse) => void) | null>(null)
  const batch = useBatch(
    ready,
    useCallback((item: QueueItem, r: RunResponse) => onBatchDone.current?.(item, r), []),
  )

  const [source, setSource] = useState<Source | null>(null)
  const [preferredMode, setMode] = useState<Mode>('full')
  // A mode switched off in Settings is never used: fall back to the one that is on.
  const mode = allowedMode(preferredMode, settings)
  /** Pipeline stage tab in the viewer; Detections after every run and when an analysis opens. */
  const [stage, setStage] = useState<Stage>('detections')
  // Full pipeline runs in two steps: Run processing shows the processed radargram, Run detection
  // then shows the boxes and the table. False between the two.
  const [detected, setDetected] = useState(true)
  const [threshold, setThreshold] = useState(THRESHOLD_DEFAULT)
  const [meta, setMeta] = useState<MetaStrings>(EMPTY_META)
  const [metaOpen, setMetaOpen] = useState(true)
  /** Mode and metadata of the result on screen: the form is prefilled from it, and edits are compared to it. */
  const [shownSetup, setShownSetup] = useState<{ mode: Mode; meta: ShownMeta; steps: StepChoice; gainFrom: GainFrom; outputs: OutputChoice; pair: PairField } | null>(null)
  const [stepChoice, setStepChoice] = useState<StepChoice>(() => copyStepChoice())
  /**
   * Where the gain method comes from. default: the API's default for the input and version
   * (defaultGain), so it follows a change of input or a /health that answers late; user: the
   * user picked AGC or SEC; saved: the gain a saved analysis ran with. Only default ignores
   * stepChoice.gain.
   */
  const [gainFrom, setGainFrom] = useState<GainFrom>('default')
  /** Depth and migration, and pipe estimation. Ticked is not yet shown. */
  const [outputs, setOutputs] = useState<OutputChoice>(DEFAULT_OUTPUTS)
  /** The ticked outputs a run has already shown. Unticking clears one at once. */
  const [revealed, setRevealed] = useState<OutputChoice>(DEFAULT_OUTPUTS)
  /** The two choices sent with the run in progress, so a later untick is not what gets saved. */
  const runOutputs = useRef(DEFAULT_OUTPUTS)
  /** Which of εr and velocity the form edits and sends (API 2.0; the other is derived). */
  const [pair, setPair] = useState<PairField>('eps_r')
  const [sel, setSel] = useState<Selection | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [zipping, setZipping] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [name, setName] = useState<string | null>(null)
  // True on Home; false once the user starts a new analysis (the empty analysis screen).
  const [landing, setLanding] = useState(true)
  const [dialog, setDialog] = useState<'auth' | 'info' | 'settings' | null>(null)
  /** Catalog samples (featured: false) the user can add to this browser. */
  const [addSamplesOpen, setAddSamplesOpen] = useState(false)

  /** Open project window (main column), or null. */
  const [projectViewId, setProjectViewId] = useState<string | null>(null)
  /** A project's New analysis window: the project and the B-scans picked so far. */
  const [draft, setDraft] = useState<{ projectId: string; items: DraftItem[] } | null>(null)
  /** The saved analysis being shown (null until the first run of a new one finishes). */
  const [analysisId, setAnalysisId] = useState<string | null>(null)
  const [renamingTitle, setRenamingTitle] = useState(false)
  const [listRenaming, setListRenaming] = useState<ItemKey | null>(null)
  const [menu, setMenu] = useState<{ key: ItemKey; anchor: HTMLElement; from: 'list' | 'top' } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<ItemKey | null>(null)
  const [deleteWithAnalyses, setDeleteWithAnalyses] = useState(false)
  const [moveId, setMoveId] = useState<string | null>(null)
  const [rejected, setRejected] = useState<string[]>([])
  const fileToken = useRef(0)
  /** A sample's stored result is being fetched (API 2.1): the viewer shows its loading state. */
  const [storedLoading, setStoredLoading] = useState(false)
  /** Bumped by anything that replaces the input or starts a run: a late stored result is then ignored. */
  const storedToken = useRef(0)
  /** Mode and metadata the latest single run was sent with. */
  const lastSetup = useRef<RunSetup | null>(null)
  /** Setup of the picked sample's first finished run: a later run with another setup is saved as "(edited)". */
  const firstSampleSetup = useRef<RunSetup | null>(null)
  /** Tablets: the side menu drawer. */
  const [drawerOpen, setDrawerOpen] = useState(false)
  /** Phones: the list page opened from the bottom nav (Samples, Projects, Analyses), or null. */
  const [navPage, setNavPage] = useState<NavSectionId | null>(null)
  /** Phones: the setup bottom sheet (steps 2 and 3). */
  const [sheetOpen, setSheetOpen] = useState(false)
  /** Phones: the Export menu of the bottom bar (anchored to its button). */
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null)
  /** The central view (stage tabs and the active tab's viewer): what Full screen shows. */
  const centralRef = useRef<HTMLDivElement>(null)
  const fullscreen = useFullscreen(centralRef)

  // Runs send what the user typed (see userMeta): file and default values of the shown result are
  // resolved again by the API, so they are neither sent nor checked against the ranges.
  // API 2.0 backends also take εr (or velocity, never both) and the antenna offset; 1.1 rejects them.
  const extendedMeta = backend.supportsCircles
  const apiVersion = backend.health?.api_version ?? null
  const metaOptions = useMemo(() => ({ pair: extendedMeta ? pair : ('velocity_m_ns' as const), extended: extendedMeta }), [extendedMeta, pair])
  const { values: metaValues, errors: metaErrors } = useMemo(
    () => parseMetadata(userMeta(meta, shownSetup?.meta ?? null), metaOptions),
    [meta, shownSetup, metaOptions],
  )
  const metaInvalid = Object.keys(metaErrors).length > 0

  const libOk = lib.state.status === 'ok' ? lib.state : null
  const viewedProject = projectViewId ? lib.getProject(projectViewId) : null
  const draftProject = draft ? lib.getProject(draft.projectId) : null
  const currentAnalysis = analysisId ? lib.getAnalysis(analysisId) : null
  const parentProject = currentAnalysis?.projectId ? lib.getProject(currentAnalysis.projectId) : null

  const result = projectViewId || draft ? null : run.result
  const shown = useMemo(() => (result ? filterByThreshold(result.detections, threshold) : []), [result, threshold])
  // Null when Pipe location can open. The viewer reads the same answer through PipeTabProvider.
  // A chosen Pipe location tab that can no longer open (the last circle dropped below
  // the threshold, or the result has no depth axis) goes back to Detections.
  const pipeReason = useMemo(() => pipeTabReason(backend.supportsCircles, result, shown), [backend.supportsCircles, result, shown])
  // A tab the Outputs checkboxes hide goes to Detections, or to Preprocessing before detection.
  const land: Stage = !detected && mode === 'full' ? 'preprocessing' : 'detections'
  if ((stage === 'depth' || stage === 'migration') && !revealed.depth) setStage(land)
  if (stage === 'pipes' && !revealed.pipes) setStage(land)
  if (stage === 'pipes' && revealed.pipes && pipeReason != null) setStage('detections')
  const topId = useMemo(
    () => result?.detections.reduce<Detection | null>((best, d) => (!best || d.confidence > best.confidence ? d : best), null)?.id ?? null,
    [result],
  )
  const current = result && sel?.runId === result.run_id ? sel : null
  /** The input the steps apply to: the chosen one, else the shown result's (an upload is not kept). */
  const inputKind = source ? sourceKind(source) : (result?.input.kind ?? null)
  const inputGain: GainMethod = defaultGain(inputKind, apiVersion)
  /** The steps shown and sent: the gain is the API's default unless it was set. */
  const choice = useMemo(() => (gainFrom === 'default' ? { ...stepChoice, gain: inputGain } : stepChoice), [stepChoice, gainFrom, inputGain])
  /** The steps of the result on screen, resolved the same way. */
  const shownSteps = useMemo(
    () => (shownSetup ? (shownSetup.gainFrom === 'default' ? { ...shownSetup.steps, gain: inputGain } : shownSetup.steps) : null),
    [shownSetup, inputGain],
  )
  const selectedId = current ? current.id : topId

  /**
   * Prefill the setup from a result on screen: its mode, steps and the metadata values it used, panel open.
   * No steps (a stored sample result, an analysis saved without them): every step and the default gain.
   */
  const showSetupOf = (r: RunResponse, m: Mode, stepsChoice: StepChoice | null | undefined, from: GainFrom, saved?: OutputChoice) => {
    const sm = shownMeta(r.metadata)
    const steps = copyStepChoice(stepsChoice)
    const gain: GainFrom = stepsChoice ? from : 'default'
    // No saved choice: both stay off, even when the result already holds the views.
    const asked = savedOutputs(saved)
    setShownSetup({ mode: m, meta: sm, steps, gainFrom: gain, outputs: asked, pair })
    setMeta(sm.strings)
    setStepChoice(steps)
    setGainFrom(gain)
    setOutputs(asked)
    setRevealed(asked)
    setMetaOpen(true)
  }

  /** A new input: keep only the values the user typed, not the last result's file or default values. */
  const forgetShown = () => {
    setMeta(userMeta(meta, shownSetup?.meta ?? null))
    setShownSetup(null)
  }

  /**
   * A selected sample: its metadata from /samples (API 2.0) fills the fields the user has not
   * typed, with the badge "sample"; edits then follow the same rules as after a run.
   */
  const showSampleSetup = (s: Sample) => {
    const sm = sampleMeta(s)
    if (!sm) return forgetShown()
    const typed = userMeta(meta, shownSetup?.meta ?? null)
    const strings = { ...sm.strings }
    for (const f of METADATA_FIELDS) if (typed[f].trim() !== '') strings[f] = typed[f]
    setShownSetup({ mode: s.default_mode, meta: sm, steps: copyStepChoice(), gainFrom: 'default', outputs: DEFAULT_OUTPUTS, pair })
    setOutputs(DEFAULT_OUTPUTS)
    setRevealed(DEFAULT_OUTPUTS)
    setMeta(strings)
    setMetaOpen(true)
  }

  /** Back to an empty single-analysis state (Home when no project is open). */
  const clearAnalysis = () => {
    fileToken.current++
    storedToken.current++
    setStoredLoading(false)
    run.reset()
    forgetShown()
    setSource(null)
    setMode('full')
    setStepChoice(copyStepChoice())
    setGainFrom('default')
    setOutputs(DEFAULT_OUTPUTS)
    setRevealed(DEFAULT_OUTPUTS)
    setName(null)
    setAnalysisId(null)
    setRenamingTitle(false)
    setFileError(null)
    setChecking(false)
    setNotice(null)
  }

  const resetAnalysis = () => {
    clearAnalysis()
    setMeta(EMPTY_META)
    setProjectViewId(null)
    setDraft(null)
  }
  /** Home: the landing page (banner, intro, figure, samples), no analysis controls. */
  const goHome = () => {
    resetAnalysis()
    setLanding(true)
  }
  /** A new, empty analysis: step 1 in the main column, steps 2 and 3 in the right panel. */
  const newAnalysis = () => {
    resetAnalysis()
    setLanding(false)
  }

  const startRun = useCallback(
    (src: Source, m: Mode, askMigration = false, keepDetected = false) => {
      if (metaInvalid) {
        setMetaOpen(true)
        return
      }
      setNotice(null)
      storedToken.current++
      setStoredLoading(false)
      const runMode = allowedMode(m, settings)
      // Full pipeline: this is Run processing; the detections wait for Run detection.
      // A reveal re-run keeps the detections that are already on screen.
      setDetected(keepDetected || runMode !== 'full')
      if (!keepDetected) setStage(runMode === 'full' ? 'preprocessing' : 'detections')
      const fields = processingFields(choice, sourceKind(src), runMode, apiVersion)
      lastSetup.current = { mode: runMode, metadata: metaValues, steps: choice }
      runOutputs.current = outputs
      // Ordinary runs omit migrate, so the server default (and a stored sample) still match.
      // askMigration is the one exception: showing Depth for a result made without it.
      // An image in detector mode never receives the field.
      const imageDetector = runMode === 'detector' && sourceKind(src) === 'image'
      const base = {
        mode: runMode,
        metadata: metaValues,
        ...fields,
        ...(askMigration && backend.supportsCircles && !imageDetector ? { migrate: true as const } : {}),
      }
      run.run(src.type === 'sample' ? { ...base, sampleId: src.sample.id } : { ...base, file: src.file }, sourceKind(src))
    },
    [metaInvalid, metaValues, run, settings, choice, apiVersion, outputs, backend.supportsCircles],
  )

  const pickSample = (s: Sample) => {
    setLanding(false)
    fileToken.current++
    firstSampleSetup.current = null
    const src: Source = { type: 'sample', sample: s }
    setProjectViewId(null)
    setDraft(null)
    setAnalysisId(null)
    setName(null)
    setSource(src)
    setMode(s.default_mode)
    setStepChoice(copyStepChoice())
    setGainFrom('default')
    setOutputs(DEFAULT_OUTPUTS)
    setRevealed(DEFAULT_OUTPUTS)
    setFileError(null)
    setChecking(false)
    run.reset()
    showSampleSetup(s)
    setDetected(true)
    // API 2.1 keeps the result of every sample's default setup: show it at once. Otherwise (or if
    // the request fails, e.g. 404 on older APIs) nothing runs until the user presses Run.
    const token = ++storedToken.current
    setStoredLoading(!!s.has_stored_result)
    if (s.has_stored_result) {
      sampleResult(s.id)
        .then((r) => {
          if (token !== storedToken.current) return
          showStoredResult({ ...r, stored: true })
        })
        .catch(() => {})
        .finally(() => {
          if (token === storedToken.current) setStoredLoading(false)
        })
    }
  }

  /**
   * A sample's stored result, as if both steps had run: every tab, the detections and the table,
   * and the setup panel prefilled with its values. It counts as the sample's first (default)
   * run, so an edited re-run is saved as "<sample name> (edited)".
   */
  const showStoredResult = (r: RunResponse) => {
    // Made with the sample's default setup: every step and the API's default gain for its kind.
    const steps = { ...copyStepChoice(), gain: defaultGain(r.input.kind, apiVersion) }
    showSetupOf(r, r.mode, null, 'default')
    setMode(r.mode)
    setDetected(true)
    setStage('detections')
    firstSampleSetup.current = { mode: r.mode, metadata: {}, steps }
    lastSetup.current = null
    run.show(r)
  }

  const pickFile = async (file: File) => {
    setLanding(false)
    storedToken.current++
    setStoredLoading(false)
    const token = ++fileToken.current
    setChecking(true)
    setFileError(null)
    const v = await validateFile(file).catch(() => ({ ok: false as const, message: 'The file could not be read' }))
    if (token !== fileToken.current) return
    setChecking(false)
    if (!v.ok) {
      setFileError(v.message)
      return
    }
    run.reset()
    forgetShown()
    setProjectViewId(null)
    setDraft(null)
    setAnalysisId(null)
    setSource({ type: 'file', file, kind: v.kind })
    setMode(v.kind === 'image' ? 'detector' : 'full')
    // A gain the user picked stays; otherwise it follows the new input's default.
    setStepChoice((c) => ({ ...copyStepChoice(), gain: c.gain }))
    if (gainFrom !== 'user') setGainFrom('default')
    setOutputs(DEFAULT_OUTPUTS)
    setRevealed(DEFAULT_OUTPUTS)
  }

  const analysisFrom = (
    r: RunResponse,
    label: string,
    sampleId: string | null,
    projectId: string | null,
    analysisName: string,
    stepsChoice?: StepChoice,
    asked?: OutputChoice,
  ): Analysis => {
    const now = Date.now()
    return {
      id: newId(),
      name: analysisName,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      archived: false,
      projectId,
      source: { kind: r.input.kind, label, sampleId },
      mode: r.mode,
      ...(stepsChoice ? { steps: copyStepChoice(stepsChoice) } : {}),
      outputs: asked ?? DEFAULT_OUTPUTS,
      threshold,
      result: r,
    }
  }

  // A finished single run becomes an analysis (or updates the one it re-ran). A bundled
  // sample is only shown, unless it is re-run with an edited mode, metadata or step choice.
  useEffect(() => {
    onRunDone.current = (r: RunResponse) => {
      const sent = lastSetup.current?.steps ?? copyStepChoice()
      const asked = runOutputs.current
      showSetupOf(r, r.mode, sent, gainFrom, asked)
      const sample = source?.type === 'sample' ? source.sample : null
      const setup = lastSetup.current ?? { mode: r.mode, metadata: {}, steps: sent }
      const outcome = singleRunOutcome({
        analysisId: analysisId && lib.getAnalysis(analysisId) ? analysisId : null,
        sampleId: sample?.id ?? null,
        setup,
        firstSampleSetup: firstSampleSetup.current,
      })
      if (outcome.kind === 'update') {
        lib.updateAnalysis(outcome.id, { result: r, mode: r.mode, threshold, steps: copyStepChoice(sent), outputs: asked })
        return
      }
      if (outcome.kind === 'skip') {
        firstSampleSetup.current ??= setup
        return
      }
      const label = source ? sourceTitle(source) : r.input.filename
      const analysisName = outcome.editedSample && sample ? editedSampleName(sample.name) : (name ?? label)
      const a = analysisFrom(r, label, sample?.id ?? null, null, analysisName, sent, asked)
      lib.saveAnalysis(a)
      setAnalysisId(a.id)
      if (outcome.editedSample) setName(analysisName)
    }
    onBatchDone.current = (item: QueueItem, r: RunResponse) => {
      lib.saveAnalysis({ ...analysisFrom(r, item.label, item.sampleId ?? null, item.projectId, item.label), threshold: THRESHOLD_DEFAULT })
      lib.updateProject(item.projectId, {})
    }
  })

  // Keep the analysis's threshold in step with the slider (debounced).
  const { getAnalysis, updateAnalysis } = lib
  useEffect(() => {
    if (!analysisId) return
    const t = setTimeout(() => {
      const a = getAnalysis(analysisId)
      if (a && a.threshold !== threshold) updateAnalysis(analysisId, { threshold }, false)
    }, 400)
    return () => clearTimeout(t)
  }, [threshold, analysisId, getAnalysis, updateAnalysis])

  // A saved analysis remembers the outputs a run revealed, not a tick that is still waiting.
  // An older analysis with no outputs stays that way while both views are hidden.
  useEffect(() => {
    if (!analysisId) return
    const a = getAnalysis(analysisId)
    if (!a) return
    const same = a.outputs
      ? a.outputs.depth === revealed.depth && a.outputs.pipes === revealed.pipes
      : !revealed.depth && !revealed.pipes
    if (same) return
    updateAnalysis(analysisId, { outputs: revealed }, false)
  }, [revealed, analysisId, getAnalysis, updateAnalysis])

  const openAnalysis = (id: string) => {
    const a = lib.getAnalysis(id)
    if (!a) return
    fileToken.current++
    storedToken.current++
    setStoredLoading(false)
    const sample = a.source.sampleId && samples.status === 'ok' ? samples.samples.find((x) => x.id === a.source.sampleId) : undefined
    setProjectViewId(null)
    setDraft(null)
    setSource(sample ? { type: 'sample', sample } : null)
    setAnalysisId(id)
    setName(a.name)
    setMode(a.mode)
    showSetupOf(a.result, a.mode, a.steps, a.steps ? 'saved' : 'default', a.outputs)
    setThreshold(a.threshold)
    setDetected(true)
    setStage('detections')
    setFileError(null)
    setNotice(null)
    setRenamingTitle(false)
    run.show(a.result)
  }

  const openProject = (id: string) => {
    clearAnalysis()
    setDraft(null)
    setRejected([])
    setProjectViewId(id)
  }

  /** Open the project's New analysis window (several B-scans, one setup). */
  const newAnalysisInProject = (projectId: string) => {
    clearAnalysis()
    setProjectViewId(null)
    setRejected([])
    setDraft({ projectId, items: [] })
  }

  const newProject = () => {
    const now = Date.now()
    const p: Project = {
      id: newId(),
      name: nextName('Project', libOk?.projects.map((x) => x.name) ?? []),
      createdAt: now,
      updatedAt: now,
      pinned: false,
      archived: false,
    }
    lib.saveProject(p)
    openProject(p.id)
  }

  // ---- project New analysis (draft) and queue ----
  const addToDraft = (items: DraftItem[]) => {
    // The first B-scan picks the default mode for the whole set (images: Detector only, raw: Full pipeline).
    if (draft && draft.items.length === 0 && items[0]) setMode(items[0].kind === 'image' ? 'detector' : 'full')
    setDraft((d) => (d ? { ...d, items: [...d.items, ...items] } : d))
  }

  const addDraftFiles = async (files: File[]) => {
    const ok: DraftItem[] = []
    const bad: string[] = []
    for (const f of files) {
      const v = await validateFile(f).catch(() => ({ ok: false as const, message: 'The file could not be read' }))
      if (v.ok) ok.push({ key: newId('d-'), label: f.name, kind: v.kind, file: f })
      else bad.push(`${f.name}: ${v.message}`)
    }
    addToDraft(ok)
    setRejected(bad)
  }

  const draftKinds = new Set(draft?.items.map((i) => i.kind) ?? [])
  const draftKind: InputKind | null = draftKinds.size === 1 ? [...draftKinds][0] : null
  const canRunDraft = !!draft && draft.items.length > 0 && !metaInvalid

  const runDraft = () => {
    if (!draft || draft.items.length === 0) return
    if (metaInvalid) {
      setMetaOpen(true)
      return
    }
    batch.add(
      draft.items.map((d) => ({
        ...d,
        key: newId('q-'),
        projectId: draft.projectId,
        mode,
        metadata: metaValues,
        status: 'pending' as const,
      })),
    )
    const pid = draft.projectId
    setDraft(null)
    setRejected([])
    setProjectViewId(pid)
  }

  const projectQueue = projectViewId ? batch.items.filter((q) => q.projectId === projectViewId) : []

  // ---- exports ----
  const exportCsvFor = (r: RunResponse, thr: number, label: string, circles = true) => {
    const now = new Date()
    const csv = detectionsToCsv(r.detections, csvContext(r, thr, now), circles)
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), exportFilename(label, now, 'csv'))
  }

  /** The annotated PNG of one tab: the one on screen for the shown result, Detections from a menu. */
  const exportPngFor = async (r: RunResponse, thr: number, label: string, tab: Stage = 'detections', tabDetected = true, circles = true) => {
    setExporting(true)
    setNotice(null)
    try {
      downloadBlob(await annotatedPng(r, thr, tab, tabDetected, circles), exportFilename(label, new Date(), 'png'))
    } catch {
      setNotice('The annotated PNG could not be created in this browser')
    } finally {
      setExporting(false)
    }
  }

  const downloadProject = async (p: Project) => {
    if (!libOk) return
    setZipping(true)
    setNotice(null)
    try {
      const zip = await projectZip(p, analysesOf(libOk.analyses, p.id), { png: (a) => annotatedPng(a.result, a.threshold) })
      downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), exportFilename(p.name, new Date(), 'zip'))
    } catch {
      setNotice('The project download could not be created in this browser')
    } finally {
      setZipping(false)
    }
  }

  // ---- rename / move / delete ----
  const renameItem = (key: ItemKey, newName: string | null) => {
    setListRenaming(null)
    if (!newName) return
    const id = key.slice(2)
    if (key.startsWith('p:')) lib.updateProject(id, { name: newName })
    else {
      lib.updateAnalysis(id, { name: newName })
      if (id === analysisId) setName(newName)
    }
  }

  const renameTitle = (n: string | null) => {
    if (viewedProject) {
      if (n) lib.updateProject(viewedProject.id, { name: n })
      return
    }
    setName(n)
    if (analysisId) lib.updateAnalysis(analysisId, { name: n ?? sourceTitle(source) })
  }

  const moveAnalysis = (target: { projectId: string | null } | { newProject: string }) => {
    if (!moveId) return
    let projectId: string | null
    if ('newProject' in target) {
      const now = Date.now()
      const p: Project = { id: newId(), name: target.newProject, createdAt: now, updatedAt: now, pinned: false, archived: false }
      lib.saveProject(p)
      projectId = p.id
    } else projectId = target.projectId
    lib.moveAnalysis(moveId, projectId)
  }

  const doDelete = () => {
    if (!confirmDelete) return
    const id = confirmDelete.slice(2)
    if (confirmDelete.startsWith('p:')) {
      lib.removeProject(id, deleteWithAnalyses)
      batch.clearProject(id)
      if (projectViewId === id) goHome()
      if (deleteWithAnalyses && currentAnalysis?.projectId === id) goHome()
    } else {
      lib.removeAnalysis(id)
      if (id === analysisId) {
        const back = currentAnalysis?.projectId
        if (back && lib.getProject(back)) openProject(back)
        else goHome()
      }
    }
    setConfirmDelete(null)
    setDeleteWithAnalyses(false)
  }

  // ---- menus ----
  const toggleMenu = (key: ItemKey, anchor: HTMLElement, from: 'list' | 'top') =>
    setMenu((m) => (m?.key === key && m.from === from ? null : { key, anchor, from }))

  const menuItems = (key: ItemKey, from: 'list' | 'top'): MenuItem[] => {
    const id = key.slice(2)
    const rename = () => (from === 'top' ? setRenamingTitle(true) : setListRenaming(key))
    if (key.startsWith('p:')) {
      const p = lib.getProject(id)
      if (!p) return []
      return [
        {
          key: 'pin',
          label: p.pinned ? 'Unpin' : 'Pin',
          icon: <PinIcon />,
          shortcut: 'P',
          run: () => lib.updateProject(id, { pinned: !p.pinned }, false),
        },
        { key: 'rename', label: 'Rename', icon: <PencilIcon />, shortcut: 'R', run: rename },
        { key: 'zip', label: 'Download project (.zip)', icon: <DownloadIcon />, run: () => void downloadProject(p) },
        { key: 'share', label: 'Share', icon: <ShareIcon />, hint: 'Needs an account' },
        {
          key: 'archive',
          label: p.archived ? 'Unarchive' : 'Archive',
          icon: <ArchiveIcon />,
          shortcut: 'A',
          run: () => lib.updateProject(id, { archived: !p.archived }, false),
          separatorBefore: true,
        },
        { key: 'delete', label: 'Delete', icon: <TrashIcon />, shortcut: 'D', run: () => setConfirmDelete(key), danger: true },
      ]
    }
    const a = lib.getAnalysis(id)
    if (!a) return []
    return [
      {
        key: 'pin',
        label: a.pinned ? 'Unpin' : 'Pin',
        icon: <PinIcon />,
        shortcut: 'P',
        run: () => lib.updateAnalysis(id, { pinned: !a.pinned }, false),
      },
      { key: 'rename', label: 'Rename', icon: <PencilIcon />, shortcut: 'R', run: rename },
      { key: 'move', label: 'Move to project…', icon: <MoveIcon />, shortcut: 'M', run: () => setMoveId(id) },
      ...(a.projectId
        ? [{ key: 'independent', label: 'Make independent', icon: <AnalysisIcon />, run: () => lib.moveAnalysis(id, null) }]
        : []),
      {
        key: 'csv',
        label: 'Export CSV',
        icon: <DownloadIcon />,
        run: () => exportCsvFor(a.result, a.threshold, a.name, a.outputs?.pipes === true),
        separatorBefore: true,
      },
      { key: 'png', label: 'Export annotated PNG', icon: <DownloadIcon />, run: () => void exportPngFor(a.result, a.threshold, a.name, 'detections', true, a.outputs?.pipes === true) },
      { key: 'share', label: 'Share', icon: <ShareIcon />, hint: 'Needs an account' },
      {
        key: 'archive',
        label: a.archived ? 'Unarchive' : 'Archive',
        icon: <ArchiveIcon />,
        shortcut: 'A',
        run: () => lib.updateAnalysis(id, { archived: !a.archived }, false),
        separatorBefore: true,
      },
      { key: 'delete', label: 'Delete', icon: <TrashIcon />, shortcut: 'D', run: () => setConfirmDelete(key), danger: true },
    ]
  }

  const onCsv = () => {
    if (result) exportCsvFor(result, threshold, name ?? result.input.filename, revealed.pipes)
  }
  const onPng = () => {
    if (result) void exportPngFor(result, threshold, name ?? result.input.filename, stage, detected, revealed.pipes)
  }

  const select = (from: 'box' | 'row') => (id: number) => {
    if (result) setSel({ runId: result.run_id, id, from })
  }

  const busy = run.status === 'queued' || run.status === 'uploading' || run.status === 'running'
  const canRun = !projectViewId && !!source && !metaInvalid && !busy
  const runCurrent = useCallback(() => {
    if (source && !busy) startRun(source, mode)
  }, [source, busy, startRun, mode])

  // The setup differs from the result on screen (mode, a step or a metadata value): the result is stale.
  // A ticked output that is not shown yet also counts, so the current Run button turns on.
  const bodyChanged =
    !!result && !!shownSetup && (mode !== shownSetup.mode || metaChanged(meta, shownSetup.meta) || !sameSteps(choice, shownSteps))
  const outputPending = (!!result && outputs.depth && !revealed.depth) || (!!result && outputs.pipes && !revealed.pipes)
  const setupChanged = bodyChanged || outputPending
  const fullMode = allowedMode(mode, settings) === 'full'
  const stepsControl: StepsControl = useMemo(
    () => ({
      choice,
      onChange: (next: StepChoice) => {
        if (next.gain !== choice.gain) setGainFrom('user')
        setStepChoice(next)
      },
      kind: source ? sourceKind(source) : (result?.input.kind ?? null),
      mode: fullMode ? 'full' : 'detector',
      supportsSteps: backend.supportsCircles,
      processing: result?.processing ?? null,
      baseline: result && shownSteps ? shownSteps : null,
      resetGain: () => {
        if (!shownSetup) return
        setGainFrom(shownSetup.gainFrom)
        setStepChoice((current) => ({ ...current, gain: shownSetup.steps.gain }))
      },
    }),
    [choice, source, result, fullMode, backend.supportsCircles, shownSteps, shownSetup],
  )
  // A tick alone must not make the processed radargram look stale: Run detection stays the
  // button between the two steps, and it is the button that reveals a stored result.
  const revealOnly = outputPending && !bodyChanged
  const depthMissing = !!result && outputs.depth && !revealed.depth && !holdsDepth(result)
  const pipesMissing = !!result && outputs.pipes && !revealed.pipes && !holdsPipes(result)
  // The result already has what was ticked, so Run can show it without a file or a request.
  const revealHeld = revealOnly && !depthMissing && !pipesMissing
  const processedReady = !!result && result.mode === 'full' && !detected && !bodyChanged && !busy
  // Re-running the same input is allowed at any time (same or changed setup), except over a stored
  // result (API 2.1) with its detections shown: the same setup would give the same result, so Run
  // waits for a change of mode, value or a ticked output.
  const storedUnchanged = !!result?.stored && detected && !bodyChanged && !outputPending
  const canProcess = canRun && !storedUnchanged && !storedLoading && !revealOnly
  const canDetect = fullMode
    ? !busy && !storedLoading && (processedReady || (revealOnly && (revealHeld || !!source)))
    : (canRun && !storedUnchanged && !storedLoading) || (revealHeld && !busy && !storedLoading)
  const step = nextStep({ mode: fullMode ? 'full' : 'detector', canProcess, canDetect })
  // Show the ticked views at once when this result already holds them; otherwise run, and ask
  // for migration only when this result was made without it.
  const revealOrRun = (): 'revealed' | 'ran' => {
    if (!result) return 'ran'
    if (!depthMissing && !pipesMissing) {
      setRevealed({ depth: outputs.depth, pipes: outputs.pipes })
      return 'revealed'
    }
    if (!source) return 'ran'
    startRun(source, mode, depthMissing && !migrationChoice(result), detected)
    return 'ran'
  }
  const steps: RunSteps = {
    mode: fullMode ? 'full' : 'detector',
    canProcess,
    canDetect,
    onProcess: () => {
      if (revealOnly) return revealOrRun()
      runCurrent()
    },
    // Full pipeline: the server already returned the detections with the processed radargram;
    // Run detection shows them. A ticked output opens from the same result when it holds it.
    // Detector only: one run.
    onDetect: () => {
      if (revealOnly) {
        // A request of its own moves to preprocessing; only an instant reveal also shows detections.
        if (revealOrRun() === 'revealed' && !detected && fullMode) {
          setDetected(true)
          setStage('detections')
        }
        return
      }
      if (!fullMode) return runCurrent()
      setDetected(true)
      setStage('detections')
    },
    processTitle: !source
      ? result
        ? 'The uploaded file is not kept: upload it again to re-run'
        : 'Choose a file or a sample first'
      : storedUnchanged
        ? STORED_TITLE
        : 'Time-zero, dewow, background removal and gain (Ctrl + Enter)',
    detectTitle: revealOnly
      ? 'Show the ticked outputs for this result (Ctrl + Enter)'
      : fullMode
        ? processedReady
          ? 'Show the detections found in the processed radargram (Ctrl + Enter)'
          : detected && result
            ? 'Detections are shown: run processing again to re-run'
            : 'Run processing first'
        : !source
          ? result
            ? 'The uploaded file is not kept: upload it again to re-run'
            : 'Choose a file or a sample first'
          : storedUnchanged
            ? STORED_TITLE
            : 'Run the detector on the image as it is (Ctrl + Enter)',
  }
  const runNext = () => {
    if (step === 'process') steps.onProcess()
    else if (step === 'detect') steps.onDetect()
  }
  const runNextRef = useRef(runNext)
  useEffect(() => {
    runNextRef.current = runNext
  })

  // Ctrl/Cmd + Enter runs the next step (processing, then detection) from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
      if (step && !busy) {
        e.preventDefault()
        runNextRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, busy])

  // On a phone the results sit below the fold: bring them into view when a run finishes.
  useEffect(() => {
    if (run.status !== 'done' || !phone) return
    const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById('viewer')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }, [run.status, phone])

  const home = landing && !projectViewId && !draft && !source && !result && run.status === 'idle'
  // Steps 2 and 3 (right panel): everywhere but Home. With a result on screen they show the values
  // the run used and offer "Re-run with these values"; in the project window they set up the next B-scans.
  const showSetup = !home

  const placeholder = storedLoading
    ? 'Loading the stored result…'
    : run.status === 'queued'
      ? 'Waiting for the detector server…'
      : run.status === 'uploading' || run.status === 'running'
        ? fullMode
          ? 'Running processing…'
          : 'Running detection…'
        : run.status === 'error'
          ? 'No result. See the message above'
          : source
            ? 'Ready to run'
            : 'Choose a sample or upload a B-scan to start'

  const title = viewedProject ? viewedProject.name : draft ? 'New analysis' : (name ?? sourceTitle(source))
  // "Project / analysis" in the top bar, like the project / chat title on claude.ai.
  const crumbProject = draft ? draftProject : parentProject
  const crumb = crumbProject ? { label: crumbProject.name, onClick: () => openProject(crumbProject.id) } : null
  const chip = viewedProject
    ? `Project · ${analysesOf(libOk?.analyses ?? [], viewedProject.id).length} B-scans`
    : draft
      ? `${draft.items.length} selected`
      : source || !result
        ? kindLabel(source)
        : result.input.kind === 'image'
          ? 'Saved · image'
          : 'Saved · gprMax'
  const topKey: ItemKey | null = viewedProject ? `p:${viewedProject.id}` : draft ? null : analysisId ? `a:${analysisId}` : null

  // Featured samples, then catalog samples added in this browser. The full list stays in `samples`
  // (an opened analysis can still find a sample that was later removed).
  const shownSamples = useMemo(() => {
    if (samples.status !== 'ok') return samples
    return { status: 'ok' as const, samples: listedSamples(samples.samples, settings.addedSamples) }
  }, [samples, settings.addedSamples])
  const hasCatalog = samples.status === 'ok' && samples.samples.some(isCatalogSample)
  const catalogToAdd =
    samples.status === 'ok' ? samples.samples.filter((s) => isCatalogSample(s) && !settings.addedSamples.includes(s.id)) : []

  const nav = {
    library: lib.state,
    current: { projectId: projectViewId ?? draft?.projectId ?? currentAnalysis?.projectId ?? null, analysisId },
    renaming: listRenaming,
    menuOpen: menu?.from === 'list' ? menu.key : null,
    onRename: renameItem,
    onMenu: (key: ItemKey, anchor: HTMLElement) => toggleMenu(key, anchor, 'list'),
  }

  // Side menu actions that leave the menu also close the drawer (tablets) and, on phones, the list page.
  const closeDrawer = () => setDrawerOpen(false)
  const leaveMenu = () => {
    setDrawerOpen(false)
    setNavPage(null)
  }
  const leftNavProps = {
    samples: shownSamples,
    // A sample run is not an analysis: the sample is what is highlighted (until an edited re-run is saved).
    activeSampleId: !projectViewId && !draft && !analysisId && source?.type === 'sample' ? source.sample.id : null,
    onPickSample: (s: Sample) => {
      leaveMenu()
      pickSample(s)
    },
    onNewAnalysis: () => {
      leaveMenu()
      newAnalysis()
    },
    onNewProject: () => {
      leaveMenu()
      newProject()
    },
    onAddSamples: hasCatalog
      ? () => {
          closeDrawer()
          setAddSamplesOpen(true)
        }
      : undefined,
    onRemoveAdded: (id: string) => updateSettings(withoutAddedSample(settings, id)),
    onSignIn: () => {
      closeDrawer()
      setDialog('auth')
    },
    onSettings: () => {
      closeDrawer()
      setDialog('settings')
    },
    onHome: () => {
      leaveMenu()
      goHome()
    },
    showSamples: settings.showSamples,
    projectCount: libOk ? libOk.projects.filter((p) => !p.archived).length : 0,
    analysisCount: libOk ? independentAnalyses(libOk.analyses, libOk.projects).filter((a) => !a.archived).length : 0,
    projectsNav: (
      <ProjectsNav
        {...nav}
        onOpenProject={(id) => {
          leaveMenu()
          openProject(id)
        }}
        onOpenAnalysis={(id) => {
          leaveMenu()
          openAnalysis(id)
        }}
      />
    ),
    analysesNav: (
      <AnalysesNav
        {...nav}
        onOpenAnalysis={(id) => {
          leaveMenu()
          openAnalysis(id)
        }}
        onSignIn={() => {
          closeDrawer()
          setDialog('auth')
        }}
      />
    ),
  }

  // Phones: the list page on screen (none off phones, and no Samples page with samples hidden).
  const page = phone && navPage && (navPage !== 'samples' || settings.showSamples) ? navPage : null
  // Phones: the bottom nav item of the screen on view.
  const navActive: NavItemId = page
    ? page
    : home
      ? 'home'
      : projectViewId || draft || currentAnalysis?.projectId
        ? 'projects'
        : source?.type === 'sample' && !analysisId
          ? 'samples'
          : 'analyses'
  const selectNav = (id: NavItemId) => {
    if (id === 'home') {
      leaveMenu()
      goHome()
    } else setNavPage(id)
    // A new page starts at its top (phones scroll the whole page).
    document.scrollingElement?.scrollTo?.({ top: 0 })
  }

  // Phones: the bottom sheet holds steps 2 and 3; offered, like the desktop panel, only while
  // setting up or running an analysis (with an input chosen).
  const sheetAvailable = phone && !page && showSetup && (!!draft || !!source || busy || !!result)
  const runFromBar = () => {
    if (metaInvalid) {
      setMetaOpen(true)
      setSheetOpen(true)
    } else runNext()
  }
  // Phones: what the bottom action bar offers (none on Home and in the project window).
  const barKind: 'batch' | 'result' | 'setup' | null = !phone || page
    ? null
    : draft && draftProject
      ? 'batch'
      : viewedProject
        ? null
        : result && !busy && detected
          ? 'result'
          : source || busy
            ? 'setup'
            : null

  const setupProps = {
    source: draft ? null : source,
    mode,
    onMode: setMode,
    modes: settings.modes,
    metaOpen,
    onToggleMeta: () => setMetaOpen((o) => !o),
    meta,
    onMeta: (f: MetadataField, v: string) => setMeta((m) => ({ ...m, [f]: v })),
    metaOptions: {
      ...metaOptions,
      onPair: setPair,
      note: source?.type === 'sample' ? (source.sample.metadata?.note ?? null) : null,
    },
    metaErrors,
    run,
    steps,
    modelRevision: backend.health?.model.revision ?? null,
    shownMeta: shownSetup?.meta ?? null,
    shownRun:
      result && shownSetup
        ? { mode: shownSetup.mode, meta: shownSetup.meta.strings, pair: shownSetup.pair }
        : null,
    outputs,
    onOutputs: (next: OutputChoice) => {
      setOutputs(next)
      // Unticking hides that view at once. Ticking waits for the current Run button.
      setRevealed((cur) => ({ depth: next.depth ? cur.depth : false, pipes: next.pipes ? cur.pipes : false }))
    },
    migrateApi: backend.supportsCircles,
  }
  const batchSetup = draft
    ? {
        count: draft.items.length,
        kind: draftKind,
        canRun: canRunDraft,
        onRun: runDraft,
      }
    : null

  const deleting = confirmDelete
    ? confirmDelete.startsWith('p:')
      ? { kind: 'project' as const, item: lib.getProject(confirmDelete.slice(2)) }
      : { kind: 'analysis' as const, item: lib.getAnalysis(confirmDelete.slice(2)) }
    : null
  const deletingCount = deleting?.kind === 'project' && deleting.item && libOk ? analysesOf(libOk.analyses, deleting.item.id).length : 0

  const showPipes = revealed.pipes && stage === 'pipes' && pipeReason == null && !!result
  // Full screen holds only the central view, so menus anchored outside it (the export menu,
  // an item menu) would stay behind it: close them first. The panels keep their state.
  const centralShown = !page && !projectViewId && !draft && !home && (busy || !!result || storedLoading)
  const enterFullscreen =
    fullscreen.supported && centralShown
      ? () => {
          setExportAnchor(null)
          setMenu(null)
          fullscreen.enter()
        }
      : null
  const pipeVelocity = result?.axes.depth?.velocity_m_ns ?? null

  return (
    <StepsProvider value={stepsControl}>
    <MigrationTabProvider enabled={migrationTabTitle(result) == null} reason={migrationTabTitle(result) ?? ''}>
    <PipeTabProvider enabled={pipeReason == null} reason={pipeReason ?? ''}>
    <div className={'app layout-' + bp}>
      {desktop && panels.leftOpen && (
        <>
          <LeftNav width={panels.leftW} onHide={panels.toggleLeft} {...leftNavProps} />
          <ResizeHandle side="left" width={panels.leftW} onResize={panels.setLeftW} label="Resize side menu (arrow keys)" />
        </>
      )}
      {/* Tablets only: phones have the bottom nav instead. */}
      {!desktop && !phone && (
        <Drawer open={drawerOpen} onClose={closeDrawer} label="Side menu">
          <LeftNav variant="drawer" onHide={closeDrawer} {...leftNavProps} />
        </Drawer>
      )}

      <main className="main">
        <TopBar
          layout={bp}
          onOpenDrawer={() => setDrawerOpen(true)}
          onSettings={() => setDialog('settings')}
          title={title}
          bare={home || !!page}
          crumb={crumb}
          editable={!draft}
          customTitle={viewedProject ? true : name != null}
          onRename={renameTitle}
          renaming={renamingTitle}
          onRenamingChange={setRenamingTitle}
          onProjectMenu={topKey ? (anchor) => toggleMenu(topKey, anchor, 'top') : null}
          projectMenuOpen={menu?.from === 'top'}
          onInfo={() => setDialog('info')}
          kindLabel={chip}
          theme={theme}
          onToggleTheme={toggleTheme}
          leftOpen={panels.leftOpen}
          rightOpen={panels.rightOpen}
          // The setup panel, or on Home the About panel: one toggle and one rightOpen for both,
          // so the choice carries over. Phones have no right panel (the top bar hides the toggle).
          rightAvailable={showSetup || home}
          onToggleLeft={panels.toggleLeft}
          onToggleRight={panels.toggleRight}
          onFullscreen={enterFullscreen}
        />
        <div className="scroll main-scroll">
          <div className="main-inner">
            <StatusBanner
              backend={backend.status}
              slow={backend.slow}
              onRetryBackend={backend.retry}
              run={run}
              notice={notice}
            />
            {page ? (
              <NavPage key={page} page={page} {...leftNavProps} />
            ) : viewedProject ? (
              <>
                {SHOW_MPHIL_BANNER && <PrototypeBanner />}
                <ProjectView
                  project={viewedProject}
                  analyses={analysesOf(libOk?.analyses ?? [], viewedProject.id)}
                  queue={projectQueue}
                  running={batch.runningProject === viewedProject.id}
                  paused={batch.paused}
                  zipping={zipping}
                  onNewAnalysis={() => newAnalysisInProject(viewedProject.id)}
                  onPause={batch.pause}
                  onResume={batch.resume}
                  onRetryFailed={() => batch.retryFailed(viewedProject.id)}
                  onRemoveQueued={batch.removeItem}
                  onOpen={openAnalysis}
                  onMenu={(id, anchor) => toggleMenu(`a:${id}`, anchor, 'list')}
                  menuOpenId={menu?.from === 'list' && menu.key.startsWith('a:') ? menu.key.slice(2) : null}
                  onCsv={(a) => exportCsvFor(a.result, a.threshold, a.name)}
                  onPng={(a) => void exportPngFor(a.result, a.threshold, a.name)}
                  onZip={() => void downloadProject(viewedProject)}
                />
              </>
            ) : draft && draftProject ? (
              <NewAnalysisView
                project={draftProject}
                items={draft.items}
                rejected={rejected}
                modeLabel={mode === 'full' ? 'Full pipeline' : 'Detector only'}
                canRun={canRunDraft}
                onAddFiles={(files) => void addDraftFiles(files)}
                onRemove={(key) => setDraft((d) => (d ? { ...d, items: d.items.filter((i) => i.key !== key) } : d))}
                onRun={runDraft}
                onCancel={() => openProject(draft.projectId)}
                setupInSheet={phone}
              />
            ) : home ? (
              <EmptyState
                showSamples={settings.showSamples}
                samples={shownSamples}
                onPickSample={pickSample}
                onFile={pickFile}
                infoInPanel={!phone && panels.rightOpen}
                waking={backend.status === 'waking'}
              />
            ) : (
              <>
                {SHOW_MPHIL_BANNER && <PrototypeBanner />}
                {/* Step 1 only while choosing the input: once a run starts, the results take its place and
                    steps 2 and 3 (right panel) re-run the same input. */}
                {!result && !busy && !storedLoading && (
                  <section className="input-step card" aria-label="Input B-Scan">
                    <p className="sec-title">1 · Input B-Scan</p>
                    <UploadDrop
                      onFile={pickFile}
                      fileName={!source ? null : source.type === 'file' ? source.file.name : `${source.sample.name} · bundled sample`}
                      error={fileError}
                      checking={checking}
                    />
                    {source && !phone && !panels.rightOpen && (
                      <RunButtons steps={steps} run={run} size="inline" />
                    )}
                  </section>
                )}
                {(busy || result || storedLoading) && (
                  <>
                    <div ref={centralRef} className={'central-view' + (fullscreen.on ? ' fs' : '')}>
                      {fullscreen.on && (
                        <button type="button" className="btn ghost icon fs-exit" aria-label="Exit full screen" title="Exit full screen (Esc)" onClick={fullscreen.exit}>
                          <ExitFullscreenIcon />
                        </button>
                      )}
                      {showPipes && result ? (
                        <PipeLocation
                          result={result}
                          stage={stage}
                          onStage={setStage}
                          preprocessing={(result.mode ?? mode) === 'full'}
                          detected={detected}
                          depth={!!result.axes.depth}
                          showDepth={revealed.depth}
                          shown={shown}
                          selectedId={selectedId}
                          scrollToId={current?.from === 'row' ? current.id : null}
                          onSelect={select('box')}
                        />
                      ) : (
                        <Viewer
                          result={result}
                          mode={mode}
                          stage={stage}
                          onStage={setStage}
                          threshold={threshold}
                          onThreshold={setThreshold}
                          shown={shown}
                          selectedId={selectedId}
                          scrollToId={current?.from === 'row' ? current.id : null}
                          onSelect={select('box')}
                          placeholder={placeholder}
                          busy={busy || storedLoading}
                          onRun={null}
                          canRun={canRun}
                          detected={detected}
                          showDepth={revealed.depth}
                          showPipes={revealed.pipes}
                        />
                      )}
                    </div>
                    {!detected || storedLoading ? null : showPipes ? (
                      phone ? (
                        <PipeCards
                          shown={shown}
                          depthVelocity_m_ns={pipeVelocity}
                          selectedId={selectedId}
                          scrollToId={current?.from === 'box' ? current.id : null}
                          onSelect={select('row')}
                        />
                      ) : (
                        <PipeTable
                          shown={shown}
                          depthVelocity_m_ns={pipeVelocity}
                          selectedId={selectedId}
                          scrollToId={current?.from === 'box' ? current.id : null}
                          onSelect={select('row')}
                          onCsv={onCsv}
                          onPng={onPng}
                          exporting={exporting}
                        />
                      )
                    ) : phone ? (
                      <DetectionCards
                        shown={shown}
                        total={result ? result.detections.length : null}
                        selectedId={selectedId}
                        scrollToId={current?.from === 'box' ? current.id : null}
                        onSelect={select('row')}
                        threshold={threshold}
                      />
                    ) : (
                      <DetectionsTable
                        shown={shown}
                        total={result ? result.detections.length : null}
                        selectedId={selectedId}
                        scrollToId={current?.from === 'box' ? current.id : null}
                        onSelect={select('row')}
                        onCsv={onCsv}
                        onPng={onPng}
                        exporting={exporting}
                        threshold={threshold}
                      />
                    )}
                    {/* The run's notes close the results: after the table (or the pipe table), or
                        right under the viewer while no table is shown. */}
                    {result && <ResultNotes warnings={result.warnings} />}
                  </>
                )}
              </>
            )}
          </div>
        </div>
        {barKind === 'batch' && draft && (
          <ActionBar kind="batch" count={draft.items.length} canRun={canRunDraft} onRun={runDraft} onSettings={() => setSheetOpen(true)} />
        )}
        {barKind === 'result' && (
          <ActionBar
            kind="result"
            exportOpen={!!exportAnchor}
            exporting={exporting}
            onExport={(a) => setExportAnchor((x) => (x ? null : a))}
            onNewAnalysis={newAnalysis}
            // Re-run once the setup was edited (and the input can run again); else Setup opens the sheet.
            edited={setupChanged && !!source}
            onSetup={() => setSheetOpen(true)}
            onRerun={runFromBar}
          />
        )}
        {barKind === 'setup' && (
          <ActionBar
            kind="setup"
            run={run}
            canRun={!!step}
            onRun={runFromBar}
            onSettings={() => setSheetOpen(true)}
            label={step === 'process' ? 'Run processing' : 'Run detection'}
          />
        )}
      </main>

      {/* Phones: the main navigation. Hidden in full screen (only the central view is shown). */}
      {phone && !fullscreen.on && <BottomNav active={navActive} showSamples={settings.showSamples} onSelect={selectNav} />}

      {!phone && panels.rightOpen && showSetup && (
        <>
          {desktop && (
            <ResizeHandle side="right" width={panels.rightW} onResize={panels.setRightW} label="Resize input panel (arrow keys)" />
          )}
          <InputPanel
            width={desktop ? panels.rightW : TABLET_PANEL_W}
            {...setupProps}
            batch={batchSetup}
            project={viewedProject ? { onAdd: () => newAnalysisInProject(viewedProject.id) } : null}
          />
        </>
      )}
      {!phone && home && panels.rightOpen && (
        <HomePanel
          width={desktop ? panels.rightW : TABLET_PANEL_W}
          showSamples={settings.showSamples}
        />
      )}
      {phone && (
        <BottomSheet open={sheetOpen && sheetAvailable} onClose={() => setSheetOpen(false)} title="Settings">
          <SetupFields
            {...setupProps}
            steps={{
              ...steps,
              onProcess: () => {
                setSheetOpen(false)
                steps.onProcess()
              },
              onDetect: () => {
                setSheetOpen(false)
                steps.onDetect()
              },
            }}
            batch={
              batchSetup && {
                ...batchSetup,
                onRun: () => {
                  setSheetOpen(false)
                  runDraft()
                },
              }
            }
          />
        </BottomSheet>
      )}
      {exportAnchor && (
        <ItemMenu
          label="Export"
          items={[
            { key: 'csv', label: 'CSV', icon: <DownloadIcon />, run: onCsv },
            { key: 'png', label: 'Annotated PNG', icon: <DownloadIcon />, run: onPng },
          ]}
          anchor={exportAnchor}
          align="start"
          onClose={() => setExportAnchor(null)}
        />
      )}

      {menu && (
        <ItemMenu
          label={`Options for ${menu.key.startsWith('p:') ? lib.getProject(menu.key.slice(2))?.name : lib.getAnalysis(menu.key.slice(2))?.name}`}
          items={menuItems(menu.key, menu.from)}
          anchor={menu.anchor}
          align={menu.from === 'top' ? 'start' : 'end'}
          onClose={() => setMenu(null)}
        />
      )}

      <MoveDialog
        analysis={moveId ? lib.getAnalysis(moveId) : null}
        projects={libOk?.projects ?? []}
        onClose={() => setMoveId(null)}
        onMove={moveAnalysis}
      />

      <Dialog
        open={!!deleting?.item}
        onClose={() => {
          setConfirmDelete(null)
          setDeleteWithAnalyses(false)
        }}
        title={deleting?.kind === 'project' ? 'Delete project?' : 'Delete analysis?'}
        width={420}
      >
        <p style={{ fontSize: 13 }}>
          {deleting?.kind === 'project'
            ? `“${deleting.item?.name}” will be deleted from this browser`
            : `“${deleting?.item?.name}” and its result will be deleted from this browser. This cannot be undone.`}
        </p>
        {deleting?.kind === 'project' && deletingCount > 0 && (
          <label className="check">
            <input type="checkbox" checked={deleteWithAnalyses} onChange={(e) => setDeleteWithAnalyses(e.target.checked)} />
            <span>
              <span className="check-label">
                Also delete its {deletingCount} analys{deletingCount === 1 ? 'is' : 'es'}
              </span>
              <span className="check-hint">Otherwise they move to Analyses as independent analyses</span>
            </span>
          </label>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setConfirmDelete(null)
              setDeleteWithAnalyses(false)
            }}
          >
            Cancel
          </button>
          <button type="button" className="btn danger solid" onClick={doDelete}>
            Delete
          </button>
        </div>
      </Dialog>

      <AddSamplesDialog
        open={addSamplesOpen}
        onClose={() => setAddSamplesOpen(false)}
        samples={catalogToAdd}
        onAdd={(s) => updateSettings(withAddedSample(settings, s.id))}
      />
      <AuthDialog open={dialog === 'auth'} onClose={() => setDialog(null)} />
      <InfoDialog open={dialog === 'info'} onClose={() => setDialog(null)} />
      <SettingsDialog
        open={dialog === 'settings'}
        // Closing fires the dialog's close event after Sign in already opened the next dialog: only
        // clear the dialog while Settings is still the one open.
        onClose={() => setDialog((d) => (d === 'settings' ? null : d))}
        settings={settings}
        onChange={updateSettings}
        account={currentAccount()}
        // Same as the link under the Analyses list: the sign-in dialog takes the Settings dialog's place.
        onSignIn={() => setDialog('auth')}
      />
    </div>
    </PipeTabProvider>
    </MigrationTabProvider>
    </StepsProvider>
  )
}
