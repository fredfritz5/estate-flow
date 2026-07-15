import '@testing-library/jest-dom/vitest'

// jsdom doesn't implement matchMedia; GSAP's ScrollTrigger calls it at plugin
// registration time (module load, not just component render), so any test that
// imports src/utils/motion.ts needs this stub to exist before that happens.
if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })
}
