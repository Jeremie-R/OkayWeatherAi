/**
 * User preferences: appearance and units.
 *
 * Stored in localStorage under a single key so one read/write keeps
 * everything consistent. Pure helpers only — the React side lives in
 * hooks/use-settings.tsx.
 */

export type ThemeMode = "system" | "light" | "dark";

/**
 * One axis, three mutually exclusive looks. All three are flat — the old
 * styles leaned on drop shadows for separation, which read as muddy against
 * the icons and fought the card borders for the same job.
 *
 *   modern   - bordered cards on a plain background (the original look)
 *   nocturne - deep field, generous radii, one electric accent, hairline
 *              dashed rules; separation by contrast and glow, never shadow
 *   paper    - borderless white cards floating on a cool grey page, lots of
 *              air, ink-navy accents
 */
export type AppStyle = "modern" | "nocturne" | "paper";

export type IconPack = "modern" | "candy" | "classic" | "minimal";
export type TempUnit = "c" | "f";
export type WindUnit = "kmh" | "ms" | "mph";
export type ClockFormat = "24h" | "12h";

export interface Settings {
  theme: ThemeMode;
  style: AppStyle;
  iconPack: IconPack;
  temp: TempUnit;
  wind: WindUnit;
  clock: ClockFormat;
}

export const ICON_PACKS: IconPack[] = ["modern", "candy", "classic", "minimal"];
export const APP_STYLES: AppStyle[] = ["modern", "nocturne", "paper"];

/**
 * Where people who chose a retired style land. Dropping them on the default
 * would quietly undo a choice they made; these are the nearest survivors —
 * frosted's translucent dark gradient reads closest to nocturne, material's
 * flat tonal blocks closest to paper.
 */
const RETIRED_STYLES: Record<string, AppStyle> = {
  frosted: "nocturne",
  material: "paper",
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  style: "modern",
  iconPack: "modern",
  temp: "c",
  wind: "kmh",
  clock: "24h",
};

export const SETTINGS_KEY = "okayweather.settings";

const THEMES: ThemeMode[] = ["system", "light", "dark"];
const TEMPS: TempUnit[] = ["c", "f"];
const WINDS: WindUnit[] = ["kmh", "ms", "mph"];
const CLOCKS: ClockFormat[] = ["24h", "12h"];

/** Never trust what's in storage — an old build may have written other values. */
export function normalizeSettings(raw: unknown): Settings {
  const o = (raw ?? {}) as Partial<Settings>;
  const pick = <T>(value: unknown, allowed: T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  const style =
    typeof o.style === "string" && o.style in RETIRED_STYLES
      ? RETIRED_STYLES[o.style]
      : pick(o.style, APP_STYLES, DEFAULT_SETTINGS.style);
  return {
    theme: pick(o.theme, THEMES, DEFAULT_SETTINGS.theme),
    style,
    iconPack: pick(o.iconPack, ICON_PACKS, DEFAULT_SETTINGS.iconPack),
    temp: pick(o.temp, TEMPS, DEFAULT_SETTINGS.temp),
    wind: pick(o.wind, WINDS, DEFAULT_SETTINGS.wind),
    clock: pick(o.clock, CLOCKS, DEFAULT_SETTINGS.clock),
  };
}

export function loadSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private mode / quota — the session still works, it just won't persist.
  }
}

export function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveTheme(mode: ThemeMode): "light" | "dark" {
  if (mode === "system") return systemPrefersDark() ? "dark" : "light";
  return mode;
}

/** Status-bar / PWA theme colour per resolved theme. */
const THEME_COLOR = { light: "#ffffff", dark: "#1a1c23" } as const;
/** Per-style overrides where the page is not the stock background. */
const STYLE_THEME_COLOR: Partial<Record<AppStyle, { light: string; dark: string }>> = {
  nocturne: { light: "#eef2f8", dark: "#0b1017" },
  paper: { light: "#eef1f7", dark: "#101216" },
};

/**
 * Push the settings that are expressed in CSS onto <html>. Tailwind's dark
 * variant keys off the `dark` class (see styles.css), the look off
 * data-style.
 */
export function applySettings(settings: Settings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const resolved = resolveTheme(settings.theme);
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.style = settings.style;
  // Tells the browser to render native widgets (scrollbars, form controls)
  // in the matching scheme.
  root.style.colorScheme = resolved;
  const color = (STYLE_THEME_COLOR[settings.style] ?? THEME_COLOR)[resolved];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

/**
 * Runs in <head> before first paint so a dark-mode user never sees a white
 * flash. Deliberately tiny and dependency-free; it mirrors applySettings for
 * the two attributes that affect painting.
 */
export const THEME_INIT_SCRIPT = `(function(){try{
var d=document.documentElement,s={};
try{s=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_KEY)})||"{}")}catch(e){}
var m=s.theme||"system";
var dark=m==="dark"||(m==="system"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);
d.classList.toggle("dark",dark);
var st=s.style||"modern";
if(st==="frosted")st="nocturne";else if(st==="material")st="paper";
else if(st!=="modern"&&st!=="nocturne"&&st!=="paper")st="modern";
d.dataset.style=st;
d.style.colorScheme=dark?"dark":"light";
}catch(e){}})();`;
