import { useEffect, useRef } from 'react'

export function useHideOnScroll<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    let lastY = window.scrollY
    let offset = 0
    let frame = 0

    const update = () => {
      frame = 0
      const y = window.scrollY
      const delta = y - lastY
      lastY = y
      offset = y <= 0 ? 0 : Math.max(0, Math.min(element.offsetHeight, offset + delta))
      element.style.top = `${-offset}px`
    }

    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(update)
    }

    element.style.top = '0px'
    window.addEventListener('scroll', schedule, { passive: true })
    const observer = new ResizeObserver(schedule)
    observer.observe(element)

    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      observer.disconnect()
      element.style.top = ''
    }
  }, [])

  return ref
}
