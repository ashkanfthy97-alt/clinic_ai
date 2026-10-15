export const themes = ["blue", "green", "dark"] as const;
export type Theme = (typeof themes)[number];
export const defaultTheme: Theme = "blue";
export const themeStorageKey = "clinicai-theme";
export function resolveTheme(value: unknown): Theme {
  return themes.includes(value as Theme) ? value as Theme : defaultTheme;
}
