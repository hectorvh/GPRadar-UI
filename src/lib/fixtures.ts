/** Test fixtures shaped like GPRadar-API responses: 1.1 (runResult) and 2.0 (runResult20). */
import type { Circle, Detection, RunResponse } from './types'

export function det(id: number, confidence: number, extra: Partial<Detection> = {}): Detection {
  return {
    id,
    confidence,
    box_px: { x_min: 10 * id, y_min: 5, x_max: 10 * id + 40, y_max: 60 },
    box_norm: { x_min: 0.1, y_min: 0.02, x_max: 0.3, y_max: 0.27 },
    apex: { trace: 12.5, sample: 30, distance_m: 0.25, twt_ns: 1.1, depth_m: 0.055 },
    ...extra,
  }
}

/** A minimal RunResponse for library and zip tests. */
export function runResult(filename = 'scan.png', detections: Detection[] = [det(1, 0.9), det(2, 0.1)]): RunResponse {
  const meta = { value: null, source: 'default' as const }
  return {
    run_id: `run-${filename}`,
    api_version: '1.1',
    mode: 'detector',
    model: { repo: 'hectorvh/gpradar-hyperbola-yolo', revision: 'abc1234' },
    input: { kind: 'image', filename, width_px: 224, height_px: 224, n_traces: 224, n_samples: 224 },
    metadata: { frequency_mhz: meta, time_window_ns: meta, trace_spacing_m: meta, velocity_m_ns: { value: 0.1, source: 'default' } },
    images: { processed_png: '' },
    axes: { x: { unit: 'trace', min: 0, max: 224 }, y: { unit: 'sample', min: 0, max: 224 }, depth: null },
    detections,
    warnings: [],
    timings_ms: { read: 1, preprocess: 1, inference: 1, total: 3 },
  }
}

/** A fitted circle (API 2.0) with status "ok". */
export function circle(extra: Partial<Circle> = {}): Circle {
  return {
    x_m: 1.25,
    top_depth_m: 0.42,
    centre_depth_m: 0.5,
    radius_m: 0.08,
    x_std_m: 0.01,
    centre_depth_std_m: 0.02,
    radius_std_m: 0.015,
    rms_ns: 0.4,
    n_picks: 18,
    velocity_m_ns: 0.1,
    fitted_velocity_m_ns: 0.104,
    status: 'ok',
    reason: null,
    ...extra,
  }
}

/**
 * A 2.0 RunResponse: two detections, one with a good circle fit ("ok") and one whose
 * radius could not be resolved ("radius_unresolved"); six metadata fields, one of them
 * from the bundled sample; the fit timing.
 */
export function runResult20(filename = 'scan.out'): RunResponse {
  return {
    ...runResult(filename, [
      det(1, 0.91, { circle: circle() }),
      det(2, 0.47, {
        circle: circle({
          radius_m: null,
          radius_std_m: null,
          centre_depth_m: null,
          centre_depth_std_m: null,
          fitted_velocity_m_ns: null,
          n_picks: 9,
          status: 'radius_unresolved',
          reason: 'apex too flat for the radius',
        }),
      }),
    ]),
    run_id: `run20-${filename}`,
    api_version: '2.0.0',
    mode: 'full',
    input: { kind: 'gprmax', filename, width_px: 600, height_px: 300, n_traces: 600, n_samples: 300 },
    metadata: {
      frequency_mhz: { value: 400, source: 'sample' },
      time_window_ns: { value: 40, source: 'file' },
      trace_spacing_m: { value: 0.005, source: 'file' },
      velocity_m_ns: { value: 0.1, source: 'default' },
      eps_r: { value: 8.99, source: 'default' },
      tx_rx_offset_m: { value: 0, source: 'default' },
    },
    axes: {
      x: { unit: 'm', min: 0, max: 3 },
      y: { unit: 'ns', min: 0, max: 40 },
      depth: { unit: 'm', min: 0, max: 2, velocity_m_ns: 0.1 },
    },
    timings_ms: { read: 1, preprocess: 2, inference: 3, fit: 4, total: 10 },
  }
}
