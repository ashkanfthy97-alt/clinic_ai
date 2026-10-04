/**
 * Phase 2 browser verification (read-only):
 *   1. doctor demo login       2. receptionist demo login
 *   3. protected-route redirect when logged out
 *   4. shell RTL layout at 1440 / 900 / 375
 * Default-exported function — invoked by tools/cdp.mjs --script.
 */
export default async function run({ navigate, evaljs, setViewport, clearCookies, sleep }) {
  const results = { steps: [] };
  const step = (name, data) => {
    results.steps.push({ name, ...data });
    return data;
  };

  async function waitFor(fn, timeoutMs = 20000, interval = 250) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await fn()) return true;
      await sleep(interval);
    }
    return false;
  }

  const path = () => evaljs("location.pathname + location.search");

  async function fillById(id, value) {
    await evaljs(`(() => {
      const el = document.getElementById(${JSON.stringify(id)});
      if (!el) throw new Error("missing input #" + ${JSON.stringify(id)});
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
  }

  async function loginAs(email, password) {
    await navigate("http://localhost:3000/login");
    await waitFor(async () =>
      evaljs("!!document.getElementById('email') && !!document.getElementById('password')"));
    await fillById("email", email);
    await fillById("password", password);
    await evaljs(`(() => {
      const btn = [...document.querySelectorAll("button[type=submit]")].find(b => b.closest("form"));
      if (!btn) throw new Error("no submit button");
      btn.click();
    })()`);
    return waitFor(async () => (await path()).startsWith("/dashboard"));
  }

  async function shellChecks(label) {
    const r = await evaljs(`(() => {
      const vis = (el) => !!(el && el.offsetParent !== null);
      const aside = document.querySelector("aside");
      const main = document.getElementById("main");
      const header = document.querySelector("header");
      const tabbar = [...document.querySelectorAll("nav")].find(n => n.className.includes("sticky bottom-0"));
      const chip = [...document.querySelectorAll("form")].find(f => f.querySelector("button[type=submit][title]"));
      const rect = (el) => el ? el.getBoundingClientRect() : null;
      const a = rect(aside), m = rect(main), h = rect(header), t = rect(tabbar);
      const navTexts = [...document.querySelectorAll("a")].map(x => x.textContent.trim());
      return {
        vw: window.innerWidth,
        htmlDir: document.documentElement.dir,
        htmlLang: document.documentElement.lang,
        sidebarVisible: vis(aside),
        sidebarFlushToEndEdge: a ? Math.abs(a.right - window.innerWidth) < 2 : null,
        sidebarRightOfContent: a && m ? a.left >= m.right - 1 : null,
        mainRect: m ? { left: Math.round(m.left), right: Math.round(m.right) } : null,
        sidebarRect: a ? { left: Math.round(a.left), right: Math.round(a.right), w: Math.round(a.width) } : null,
        topbarH: h ? Math.round(h.height) : null,
        tabbarVisible: vis(tabbar),
        tabbarAtBottom: t ? Math.abs(t.bottom - window.innerHeight) < 2 : null,
        chipName: chip ? chip.querySelector("span span").textContent : null,
        chipRole: chip ? chip.querySelectorAll("span span")[1]?.textContent : null,
        hasDashboardNav: navTexts.includes("میزکار"),
        hasAppointmentsNav: navTexts.includes("نوبت‌ها"),
        hasPatientsNav: navTexts.includes("بیماران"),
        placeholderShown: document.body.innerText.includes("به‌زودی"),
      };
    })()`);
    return step(label, r);
  }

  /* ---------- 3. logged-out → protected routes ---------- */
  await clearCookies();
  await navigate("http://localhost:3000/dashboard");
  const bounced = await waitFor(async () => (await path()).startsWith("/login"));
  step("protected_dashboard_logged_out", { bounced, landedAt: await path() });

  await navigate("http://localhost:3000/patients");
  await waitFor(async () => (await path()).startsWith("/login"));
  step("protected_patients_logged_out", { landedAt: await path() });

  /* ---------- 1. doctor demo login ---------- */
  const docOk = await loginAs("doctor@clinic.test", "doctor123");
  step("doctor_login", { success: docOk, landedAt: await path() });
  if (docOk) await shellChecks("shell_desktop_doctor_1440");

  /* ---------- 4. shell RTL at mid + mobile ---------- */
  await setViewport(900, 800);
  await sleep(400);
  await shellChecks("shell_mid_doctor_900");

  await setViewport(375, 720);
  await sleep(400);
  await shellChecks("shell_mobile_doctor_375");
  await setViewport(1440, 900);
  await sleep(300);

  /* ---------- logout via user chip ---------- */
  const clicked = await evaljs(`(() => {
    const btn = document.querySelector("button[title]");
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  const outOk = await waitFor(async () => (await path()).startsWith("/login"));
  step("logout_via_chip", { clicked, landedAt: await path(), success: outOk });

  /* ---------- 2. receptionist demo login ---------- */
  const recOk = await loginAs("reception@clinic.test", "reception123");
  step("receptionist_login", { success: recOk, landedAt: await path() });
  if (recOk) await shellChecks("shell_desktop_receptionist_1440");

  return results;
}
