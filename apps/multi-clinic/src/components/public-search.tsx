"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

function subscribeConnection(notify: () => void) {
  window.addEventListener("online", notify); window.addEventListener("offline", notify);
  return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); };
}
function useOffline() {
  return useSyncExternalStore(subscribeConnection, () => !navigator.onLine, () => false);
}
function subscribeStandalone(notify: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function PublicSearchForm({ query = "", baseInsurance="", supplementaryInsurance="" }: { query?: string; baseInsurance?:string; supplementaryInsurance?:string }) {
  const offline = useOffline();
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    const update = () => setSubmitting(false);
    window.addEventListener("online", update); window.addEventListener("offline", update); window.addEventListener("pageshow", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); window.removeEventListener("pageshow", update); };
  }, []);
  return <form action="/clinics" method="get" role="search" className="public-search" onSubmit={(event) => {
    if (!navigator.onLine) { event.preventDefault(); return; }
    setSubmitting(true);
  }}>
    <input type="hidden" name="baseInsurance" value={baseInsurance}/><input type="hidden" name="supplementaryInsurance" value={supplementaryInsurance}/>
    <label htmlFor="public-search">نام کلینیک یا ساختمان پزشکان</label>
    <div className="search-controls"><input id="public-search" name="q" type="search" maxLength={120} defaultValue={query} placeholder="مثلاً کلینیک یاس یا ساختمان بهار" disabled={offline} aria-describedby="search-status" /><button className="button" type="submit" disabled={offline || submitting}>{submitting ? "در حال جست‌وجو…" : "جست‌وجو"}</button></div>
    <p id="search-status" role="status">{offline ? "آفلاین هستید؛ جست‌وجو و رزرو تا اتصال دوباره در دسترس نیست." : "اطلاعات عمومی کلینیک‌ها و شعبه‌های منتشرشده"}</p>
  </form>;
}

export function PwaControls() {
  const offline = useOffline();
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const standalone = useSyncExternalStore(subscribeStandalone, () => window.matchMedia("(display-mode: standalone)").matches, () => false);
  const [installed, setInstalled] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const offer = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent); };
    const done = () => { setInstalled(true); setInstall(null); };
    window.addEventListener("beforeinstallprompt", offer); window.addEventListener("appinstalled", done);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => setMessage("پوسته آفلاین در این مرورگر فعال نشد."));
    }
    return () => { window.removeEventListener("beforeinstallprompt", offer); window.removeEventListener("appinstalled", done); };
  }, []);
  return <aside className="pwa-controls wrap" aria-label="نصب و اتصال"><p role="status">{offline ? "آفلاین هستید؛ جست‌وجو و رزرو به اتصال اینترنت نیاز دارند." : "متصل به اینترنت"} {message}</p>
    {!installed && !standalone && (install ? <button className="button small" onClick={async () => { await install.prompt(); await install.userChoice; setInstall(null); }}>نصب شبکه سلامت</button> : <details><summary>راهنمای نصب</summary><p>از منوی مرورگر، «نصب برنامه» یا «افزودن به صفحه اصلی» را انتخاب کنید. در آیفون از منوی اشتراک‌گذاری استفاده کنید.</p></details>)}
  </aside>;
}
