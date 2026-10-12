"use client";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <section className="wrap page-section" role="alert"><h1>جست‌وجو در حال حاضر در دسترس نیست</h1><p>اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.</p><button className="button" onClick={retry}>تلاش دوباره</button></section>;
}
