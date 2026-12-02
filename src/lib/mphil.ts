/**
 * Home-screen context: GPRadar is a prototype built for an application to a
 * funded MPhil at TU Dublin (enterprise partner SSE Analytics Limited).
 */

/** Show the prototype banner at the top of the home screen. */
export const SHOW_MPHIL_BANNER = true

/** 'image': the TU Dublin logo (TUD_LOGO); 'text': "TU Dublin" as plain text in the same slot. */
export const TUD_LOGO_MODE: 'image' | 'text' = 'image'

/**
 * TU Dublin logo, recoloured to the logo-mark colours (src/lib/brand.ts):
 * MARK_LIGHT in light mode, MARK_DARK in dark mode. Transparent PNGs, 160 px high.
 */
export const TUD_LOGO = {
  light: '/partners/tu-dublin-light.png',
  dark: '/partners/tu-dublin-dark.png',
  width: 286,
  height: 160,
} as const
