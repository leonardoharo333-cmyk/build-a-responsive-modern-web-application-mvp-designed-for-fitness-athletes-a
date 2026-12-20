/** Opens the existing Support drawer (owned by the Header) from anywhere on the page. */
export const OPEN_SUPPORT_EVENT = "steady:open-support";
export function openSupport() {
  window.dispatchEvent(new Event(OPEN_SUPPORT_EVENT));
}
