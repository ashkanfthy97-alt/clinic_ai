"use client";
import { useEffect, useSyncExternalStore } from "react";
import { resolveTheme, themeStorageKey } from "@/lib/theme";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("clinicai-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("clinicai-theme-change", callback);
  };
}
function snapshot() {
  try { return resolveTheme(localStorage.getItem(themeStorageKey)); }
  catch { return "blue" as const; }
}
export function ThemePicker() {
  const saved = useSyncExternalStore(subscribe, snapshot, () => "blue" as const);
  useEffect(() => { document.documentElement.dataset.theme = saved; }, [saved]);
  function change(value: string) {
    const theme = resolveTheme(value);
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(themeStorageKey, theme); } catch { /* Current tab remains usable without storage. */ }
    window.dispatchEvent(new Event("clinicai-theme-change"));
  }
  return <label className="theme-picker">تم
    <select aria-label="انتخاب تم" value={saved} onChange={event => change(event.target.value)}>
      <option value="blue">آبی روشن</option><option value="green">سبز روشن</option><option value="dark">تیره نعنایی</option>
    </select>
  </label>;
}
