"use client";
export default function OperationsError({ reset }: { reset: () => void }) {
  return (
    <section className="wrap page-section" role="alert">
      <h1>اطلاعات عملیات در دسترس نیست</h1>
      <p>دوباره تلاش کنید.</p>
      <button className="button" onClick={reset}>
        تلاش دوباره
      </button>
    </section>
  );
}
