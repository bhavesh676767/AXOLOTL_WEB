export function navigateTo(hash) {
  window.dispatchEvent(new Event('axolotl:route-transition'));
  window.setTimeout(() => { window.location.hash = hash; }, 180);
}
