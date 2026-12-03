import { useCallback, useEffect, useState, type RefObject } from 'react'

/**
 * Full screen for one element (Fullscreen API on elements): the central view, without the side
 * menu, the setup panel and the top bar. `supported` is false where the browser cannot put an
 * element in full screen (e.g. Safari on iPhone): the button is then not shown.
 * `on` is true only while `target` itself is the full-screen element.
 */
export function useFullscreen(target: RefObject<HTMLElement | null>) {
  const supported =
    typeof document !== 'undefined' &&
    !!document.fullscreenEnabled &&
    typeof HTMLElement !== 'undefined' &&
    typeof HTMLElement.prototype.requestFullscreen === 'function'
  const [on, setOn] = useState(false)

  useEffect(() => {
    const sync = () => {
      setOn(!!target.current && document.fullscreenElement === target.current)
      // The view changed size without a window resize in some browsers: let size-dependent
      // parts (menus, overlays) react as they do to a window resize.
      window.dispatchEvent(new Event('resize'))
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [target])

  const enter = useCallback(() => {
    const el = target.current
    if (!el || document.fullscreenElement) return
    void el.requestFullscreen().catch(() => {})
  }, [target])

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }, [])

  return { supported, on, enter, exit }
}
