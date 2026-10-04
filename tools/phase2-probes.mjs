/**
 * Follow-up probes: (a) icon-rail visibility per breakpoint,
 * (b) behavior of an INVALID session cookie on /login and /dashboard.
 */
export default async function run({ navigate, evaljs, setViewport, clearCookies, setCookie, sleep }) {
  const out = { rail: {}, invalidCookie: {} };

  /* ---------- login as doctor to get a valid session ---------- */
  await clearCookies();
  await navigate("http://localhost:3000/login");
  const fill = (id, v) => evaljs(`(() => {
    const el = document.getElementById(${JSON.stringify(id)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(v)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  await fill("email", "doctor@clinic.test");
  await fill("password", "doctor123");
  await evaljs(`[...document.querySelectorAll("button[type=submit]")].find(b => b.closest("form")).click()`);
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const p = await evaljs("location.pathname");
    if (p === "/dashboard") break;
    await sleep(250);
  }

  /* ---------- (a) icon rail per breakpoint ---------- */
  const railProbe = () => evaljs(`(() => {
    const asides = [...document.querySelectorAll("aside")];
    const rail = asides.find(a => a.className.includes("w-[72px]"));
    const full = asides.find(a => a.className.includes("w-64"));
    const vis = (el) => !!(el && el.offsetParent !== null);
    return {
      railElFound: !!rail,
      railVisible: vis(rail),
      fullSidebarVisible: vis(full),
      drawerOpen: !!document.querySelector("[role=dialog]"),
    };
  })()`);
  for (const w of [1440, 1024, 900, 768, 500]) {
    await setViewport(w, 800);
    await sleep(350);
    out.rail[String(w)] = await railProbe();
  }
  await setViewport(1440, 900);
  await sleep(250);

  /* ---------- (b) invalid-cookie behavior ---------- */
  // Inject a REAL invalid httpOnly session cookie at the CDP level
  // (document.cookie cannot overwrite httpOnly cookies), then observe
  // where /dashboard and /login each land.
  await setCookie("clinic_session", "forged.sig");
  await navigate("http://localhost:3000/dashboard");
  await sleep(700);
  out.invalidCookie.dashboard = await evaljs("location.pathname");
  await navigate("http://localhost:3000/login");
  await sleep(700);
  out.invalidCookie.login = await evaljs("location.pathname");
  // Repeat once more to see if it stabilizes or ping-pongs
  await navigate("http://localhost:3000/login");
  await sleep(700);
  out.invalidCookie.loginAgain = await evaljs("location.pathname");

  return out;
}
