/** Leaves the app for another site's page (e.g. Kroger's sign-in), in this
 *  tab. A module of its own so tests can stand in for the navigation, which
 *  jsdom doesn't implement. */
export function openExternalPage(url: string): void {
  window.location.assign(url);
}
