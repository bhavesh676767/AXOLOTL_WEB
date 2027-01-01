export function navigateTo(hash) {
  const current = window.location.hash;
  if (current === hash) return;
  const dashboardTabs = ['#projects', '#assembly', '#submission', '#questions', '#admin', '#setup'];
  if (dashboardTabs.includes(current) && dashboardTabs.includes(hash)) {
    window.location.hash = hash;
    return;
  }
  window.dispatchEvent(new Event('axolotl:route-transition'));
  window.setTimeout(() => { window.location.hash = hash; }, 180);
}
