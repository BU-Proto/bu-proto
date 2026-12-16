/** Whether the review tools (scroll counter, title-size slider) show: on the dev server, or where the address asks for them (`?scroll`). */
export const reviewToolsShown = () =>
  typeof window !== 'undefined' && (Boolean(import.meta.env.DEV) || new URLSearchParams(window.location.search).has('scroll'))
