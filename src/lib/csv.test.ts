import { describe, expect, it } from 'vitest'
import { CIRCLE_COLUMNS, CSV_COLUMNS, csvContext, csvField, detectionsToCsv, exportFilename } from './csv'
import { circle, det, runResult, runResult20 } from './fixtures'

const ctx = {
  mode: 'full' as const,
  revision: '789cfe568390b29f5432fbbddb1a1485970be410',
  threshold: 0.25,
  velocity: 0.1,
  date: new Date('2026-11-12T10:30:00Z'),
}

function parse(csv: string) {
  const lines = csv.split('\r\n').filter(Boolean)
  return {
    comments: lines.filter((l) => l.startsWith('#')),
    header: lines.find((l) => !l.startsWith('#'))!,
    rows: lines.filter((l) => !l.startsWith('#')).slice(1),
  }
}

/** The 1.2 columns of a row (no quoted commas in these tests). */
const first11 = (row: string) => row.split(',').slice(0, 11).join(',')
/** One row as column → cell. */
const cells = (header: string, row: string) => Object.fromEntries(header.split(',').map((h, i) => [h, row.split(',')[i]]))

describe('detectionsToCsv', () => {
  it('writes the spec columns in order: the 1.2 columns first, then the run and the circle', () => {
    const { header } = parse(detectionsToCsv([], ctx))
    expect(header).toBe(
      'id,confidence,x_min,y_min,x_max,y_max,apex_trace,apex_sample,apex_distance_m,apex_twt_ns,apex_depth_m,' +
        'eps_r,tx_rx_offset_m,steps_run,gain_method,sec_attenuation_db_m,sec_max_gain_db,sec_power,migrated,' +
        'circle_x_m,circle_top_depth_m,circle_centre_depth_m,circle_radius_m,circle_radius_std_m,circle_rms_ns,' +
        'circle_fitted_eps_r,circle_status,circle_reason,migrated_focus_x_m,migrated_focus_depth_m',
    )
    expect(header.split(',')).toEqual([...CSV_COLUMNS])
  })

  it('leaves the circle columns out when pipe estimation is off', () => {
    const { header, rows } = parse(detectionsToCsv([det(1, 0.9, { circle: circle() })], ctx, false))
    expect(header.split(',')).not.toContain('circle_x_m')
    expect(header.split(',')).not.toContain('migrated_focus_depth_m')
    expect(header.split(',')).toContain('apex_depth_m')
    expect(rows[0]).not.toContain('1.25')
    expect([...CIRCLE_COLUMNS].every((c) => !header.split(',').includes(c))).toBe(true)
  })

  it('starts with # lines for mode, model revision, threshold, velocity and date', () => {
    const { comments } = parse(detectionsToCsv([], ctx))
    expect(comments).toContain('# mode: full')
    expect(comments).toContain('# model_revision: 789cfe568390b29f5432fbbddb1a1485970be410')
    expect(comments).toContain('# confidence_threshold: 0.25')
    expect(comments).toContain('# velocity_m_ns: 0.1')
    expect(comments).toContain('# date: 2026-11-12T10:30:00.000Z')
  })

  it('respects the threshold', () => {
    const { rows } = parse(detectionsToCsv([det(1, 0.9), det(2, 0.2), det(3, 0.25)], ctx))
    expect(rows.map((r) => r.split(',')[0])).toEqual(['1', '3'])
  })

  it('writes box_px and apex values', () => {
    const d = det(7, 0.8123, {
      box_px: { x_min: 1.5, y_min: 2, x_max: 30.25, y_max: 44 },
      apex: { trace: 15.9, sample: 2.1, distance_m: 0.318, twt_ns: 0.47, depth_m: 0.0235 },
    })
    const { rows } = parse(detectionsToCsv([d], ctx))
    expect(rows.map(first11)).toEqual(['7,0.8123,1.5,2,30.25,44,15.9,2.1,0.318,0.47,0.0235'])
  })

  it('leaves physical apex fields empty when the API omits them (no metadata)', () => {
    const d = det(1, 0.5, { apex: { trace: 10, sample: 20 } })
    const { rows } = parse(detectionsToCsv([d], ctx))
    expect(first11(rows[0])).toBe('1,0.5,10,5,50,60,10,20,,,')
  })

  it('keeps comment lines on one line even if a server string has a newline', () => {
    const csv = detectionsToCsv([], { ...ctx, revision: 'abc\n=cmd' })
    expect(parse(csv).comments).toContain('# model_revision: abc =cmd')
  })

  it('writes a header with no rows when nothing passes the threshold', () => {
    expect(parse(detectionsToCsv([det(1, 0.1)], ctx)).rows).toEqual([])
  })
})

describe('run and circle columns (API 2.0)', () => {
  const date = new Date('2026-12-03T10:00:00Z')

  it('leaves them empty for a 1.1 result (no circle, no processing, no εr)', () => {
    const r = runResult()
    const { header, rows } = parse(detectionsToCsv(r.detections, csvContext(r, 0.25, date)))
    expect(rows).toHaveLength(1)
    const row = cells(header, rows[0])
    for (const c of CSV_COLUMNS.slice(11)) expect(row[c]).toBe('')
    expect(row.id).toBe('1')
  })

  it('writes the circle, εr, offset, steps, gain and migration of a 2.0 result', () => {
    const r = runResult20()
    r.processing = {
      steps_available: ['time_zero', 'dewow', 'background', 'bandpass', 'gain'],
      steps_run: ['time_zero', 'dewow', 'gain'],
      steps_skipped: [],
      parameters: { dewow_ns: 2, band_low_hz: null, band_high_hz: null, gain_method: 'sec', agc_ns: null, sec_attenuation_db_m: 3.5, sec_max_gain_db: 60, sec_power: 1 },
    }
    r.images.migrated_png = 'iVBOR'
    r.detections[0].circle = circle({ migrated_focus: { x_m: 1.26, depth_m: 0.44 } })
    const { header, rows } = parse(detectionsToCsv(r.detections, csvContext(r, 0.25, date)))
    expect(rows).toHaveLength(2)
    const [ok, unresolved] = rows.map((row) => cells(header, row))
    expect(ok).toMatchObject({
      eps_r: '8.99',
      tx_rx_offset_m: '0',
      steps_run: 'time_zero;dewow;gain',
      gain_method: 'sec',
      sec_attenuation_db_m: '3.5',
      sec_max_gain_db: '60',
      sec_power: '1',
      migrated: 'yes',
      circle_x_m: '1.25',
      circle_top_depth_m: '0.42',
      circle_centre_depth_m: '0.5',
      circle_radius_m: '0.08',
      circle_radius_std_m: '0.015',
      circle_rms_ns: '0.4',
      circle_fitted_eps_r: '8.31',
      circle_status: 'ok',
      circle_reason: '',
      migrated_focus_x_m: '1.26',
      migrated_focus_depth_m: '0.44',
    })
    expect(unresolved).toMatchObject({ circle_status: 'radius_unresolved', circle_reason: 'apex too flat for the radius', circle_radius_m: '', migrated_focus_x_m: '' })
  })

  it('writes AGC without SEC values, "no" when migration did not run, and empty circle cells without a circle', () => {
    const r = runResult20()
    r.processing = {
      steps_available: ['time_zero', 'dewow', 'background', 'bandpass', 'gain'],
      steps_run: ['time_zero', 'dewow', 'background', 'bandpass', 'gain'],
      steps_skipped: [],
      parameters: { dewow_ns: 2, band_low_hz: 1e8, band_high_hz: 8e8, gain_method: 'agc', agc_ns: 40, sec_attenuation_db_m: null, sec_max_gain_db: null, sec_power: null },
    }
    r.images.migrated_png = null
    r.detections[0].circle = null
    const { header, rows } = parse(detectionsToCsv(r.detections, csvContext(r, 0.25, date)))
    const row = cells(header, rows[0])
    expect(row).toMatchObject({ gain_method: 'agc', sec_attenuation_db_m: '', sec_max_gain_db: '', sec_power: '', migrated: 'no' })
    for (const c of CIRCLE_COLUMNS) expect(row[c]).toBe('')
  })
})

describe('csvField', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('a\nb')).toBe('"a\nb"')
  })
  it('neutralises spreadsheet formulas in text', () => {
    expect(csvField('=1+1')).toBe("'=1+1")
    expect(csvField('@SUM(A1)')).toBe("'@SUM(A1)")
  })
  it('keeps negative numbers as numbers', () => {
    expect(csvField(-1.5)).toBe('-1.5')
  })
  it('writes null, undefined and NaN as empty', () => {
    expect(csvField(null)).toBe('')
    expect(csvField(undefined)).toBe('')
    expect(csvField(Number.NaN)).toBe('')
  })
})

describe('exportFilename', () => {
  const date = new Date(2026, 10, 12, 9, 5)
  it('is gpradar_<input>_<date>.csv', () => {
    expect(exportFilename('mendeley_utility_0028.jpg', date, 'csv')).toBe('gpradar_mendeley_utility_0028_2026-11-12.csv')
  })
  it('strips paths and unsafe characters', () => {
    expect(exportFilename('C:\\scans\\my scan (1).out', date, 'png')).toBe('gpradar_my_scan_1_2026-11-12.png')
    expect(exportFilename('../../etc/passwd', date, 'csv')).toBe('gpradar_passwd_2026-11-12.csv')
  })
  it('falls back to "input" when nothing safe remains', () => {
    expect(exportFilename('???.png', date, 'csv')).toBe('gpradar_input_2026-11-12.csv')
  })
})
