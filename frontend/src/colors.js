import { useEffect, useState } from 'react'

function read() {
  const css = getComputedStyle(document.documentElement)
  const get = (name) => css.getPropertyValue(name).trim()
  return {
    ink: get('--ink'),
    muted: get('--muted'),
    surface: get('--surface'),
    line: get('--line'),
    healthy: get('--healthy'),
    caution: get('--caution'),
    strain: get('--strain'),
  }
}

/** Theme colours as plain strings, for charts. Updates when dark mode is toggled. */
export function useThemeColors() {
  const [colors, setColors] = useState(read)
  useEffect(() => {
    const observer = new MutationObserver(() => setColors(read()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return colors
}