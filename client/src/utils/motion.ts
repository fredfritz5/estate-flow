import { useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP, ScrollTrigger)

export { gsap, useGSAP }

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

type StaggerRevealOptions = {
  /** 'mount' fires as soon as the container renders; 'scroll' waits until it enters the viewport. */
  trigger?: 'mount' | 'scroll'
  stagger?: number
  y?: number
  duration?: number
  /** Re-runs the reveal whenever these change (e.g. a new page of rows) instead of mount-once. */
  dependencies?: unknown[]
}

/**
 * Fades + rises the elements matching `itemSelector` inside the returned ref, staggered.
 * Snaps straight to the final state with no motion when the user prefers reduced motion.
 */
export function useStaggerReveal<T extends HTMLElement>(
  itemSelector: string,
  { trigger = 'mount', stagger = 0.08, y = 20, duration = 0.6, dependencies = [] }: StaggerRevealOptions = {},
) {
  const containerRef = useRef<T>(null)

  useGSAP(
    () => {
      const container = containerRef.current
      if (!container) return
      const items = container.querySelectorAll(itemSelector)
      if (!items.length) return

      if (prefersReducedMotion()) {
        gsap.set(items, { opacity: 1, y: 0 })
        return
      }

      gsap.fromTo(
        items,
        { opacity: 0, y },
        {
          opacity: 1,
          y: 0,
          duration,
          ease: 'power3.out',
          stagger,
          scrollTrigger:
            trigger === 'scroll' ? { trigger: container, start: 'top 82%', once: true } : undefined,
        },
      )
    },
    { scope: containerRef, dependencies },
  )

  return containerRef
}

/**
 * Animates one element's text from 0 up to the numeric value already in it, preserving
 * whatever prefix/suffix/formatting it had (e.g. "KES 165,000" or "87%"). Pure GSAP call,
 * no ref/hook management — used directly by components that already own a GSAP scope
 * (e.g. DashboardMock, which shares one container/timeline with other entrance motion)
 * as well as by useCountUpMetrics below.
 */
export function animateCountUpElement(el: HTMLElement) {
  const raw = el.textContent || ''
  const match = raw.match(/-?\d[\d,]*\.?\d*/)
  if (!match || match.index === undefined) return

  const numberText = match[0]
  const target = Number(numberText.replace(/,/g, ''))
  if (!Number.isFinite(target)) return

  const prefix = raw.slice(0, match.index)
  const suffix = raw.slice(match.index + numberText.length)
  const decimals = (numberText.split('.')[1] || '').length
  const useThousands = numberText.includes(',')

  const proxy = { value: 0 }
  gsap.to(proxy, {
    value: target,
    duration: 1.1,
    ease: 'power2.out',
    onUpdate: () => {
      const formatted = useThousands
        ? proxy.value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
        : proxy.value.toFixed(decimals)
      el.textContent = `${prefix}${formatted}${suffix}`
    },
    onComplete: () => {
      el.textContent = raw
    },
  })
}

type CountUpOptions = {
  dependencies?: unknown[]
  /** 'mount' fires as soon as the container renders; 'scroll' waits until it enters the viewport. */
  trigger?: 'mount' | 'scroll'
}

/**
 * Animates the numeric portion of each matched element's text from 0 up to its real value.
 * Re-runs when `dependencies` change (typically when the underlying data finishes loading).
 * Snaps straight to the final text with no motion when the user prefers reduced motion.
 */
export function useCountUpMetrics<T extends HTMLElement>(
  itemSelector = '.metric-card strong',
  { dependencies = [], trigger = 'mount' }: CountUpOptions = {},
) {
  const containerRef = useRef<T>(null)

  useGSAP(
    () => {
      const container = containerRef.current
      if (!container) return
      const elements = container.querySelectorAll<HTMLElement>(itemSelector)
      if (!elements.length || prefersReducedMotion()) return

      const run = () => elements.forEach(animateCountUpElement)

      if (trigger === 'scroll') {
        ScrollTrigger.create({ trigger: container, start: 'top 80%', once: true, onEnter: run })
      } else {
        run()
      }
    },
    { scope: containerRef, dependencies },
  )

  return containerRef
}
