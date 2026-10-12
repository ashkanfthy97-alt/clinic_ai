"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="wrap page-section narrow"><h1>این بخش موقتاً در دسترس نیست</h1><p>ارتباط با خدمات برقرار نشد. کمی بعد دوباره تلاش کنید.</p><button className="button" onClick={reset}>تلاش دوباره</button></section>;
}
