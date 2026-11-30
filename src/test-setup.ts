import '@testing-library/jest-dom/vitest'

// Browser stubs only where there is a browser-like environment (node-environment tests, such as the api/ bundle check, skip them).
if (typeof window !== 'undefined') {
window.scrollTo = () => {}

// jsdom lacks IntersectionObserver / matchMedia; stub for components using reveal + nav.
class IO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(window, 'IntersectionObserver', { value: IO, writable: true })
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }),
})
}
