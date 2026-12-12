// Theme preference: "light" | "dark" | "system", kept in the em_theme cookie (1 year).
// Twin of ../EventMartVendor/lib/theme.ts.
export type ThemePref = "light" | "dark" | "system";
export const THEME_COOKIE = "em_theme";
export const DEFAULT_THEME: ThemePref = "dark";

export const parseTheme = (v: string | undefined): ThemePref => (v === "light" || v === "dark" || v === "system" ? v : DEFAULT_THEME);

/**
 * Runs in <head> before first paint: resolves "system" with prefers-color-scheme and sets <html data-theme>,
 * so there's no flash of the wrong theme. Keep it tiny and dependency-free.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark|system)/);var p=m?m[1]:"${DEFAULT_THEME}";var t=p==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):p;document.documentElement.dataset.theme=t;document.documentElement.dataset.themePref=p;}catch(e){}})();`;
