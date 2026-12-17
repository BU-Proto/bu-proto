/** Whether the review tools (the scroll counter) show: only where the address asks for them (`?scroll`). */
export const reviewToolsShown = () =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('scroll')
