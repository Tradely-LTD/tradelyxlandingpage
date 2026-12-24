/**
 * The TradelyX marketplace (web app). Every sign-up, log-in and "post" button
 * on this landing page sends people here; override with VITE_TRADELY_APP_URL
 * for a staging build.
 */
export const APP_URL = (import.meta.env.VITE_TRADELY_APP_URL || "https://web.tradelyx.com").replace(/\/$/, "");

/** A link into the marketplace, e.g. appUrl("/register"). */
export function appUrl(path: string): string {
  return `${APP_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
