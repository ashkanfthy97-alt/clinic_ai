import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fixture } from "./operations-fixture.mjs";

test("clinical note revisions and dental chart endpoints stay bound to the selected authorized encounter", { concurrency: false }, async () => {
  const f = await fixture();
  process.env.CLINICAL_RECORD_ENCRYPTION_KEY = "ef".repeat(32);
  try {
    await f.d.query("UPDATE clinics SET treatment_category='دندان‌پزشکی' WHERE id=$1", [f.a]);
    const practitionerId = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES ($1,$2,'دندان‌پزشک','دندان‌پزشکی',true) RETURNING id", [f.a, f.doctor.id])).rows[0].id;
    const serviceId = (await f.d.query("INSERT INTO services(clinic_id,name,duration_minutes,booking_policy,cancellation_policy,status) VALUES ($1,'درمان دندان',30,'رزرو','لغو','published') RETURNING id", [f.a])).rows[0].id;
    const patientId = (await f.d.query("INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES ('encrypted','clinical-workflow-phone') RETURNING id")).rows[0].id;
    const insertAppointment = async (tehranDate, hash, reference, practitioner = practitionerId) => (await f.d.query("INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES ($1,$2,$3,$4,$5,$6,$7,now(),now()+interval '30 minutes','Asia/Tehran','confirmed',$8,'manual','policy','v1',$9) RETURNING id", [f.a, f.branchA, practitioner, serviceId, patientId, "clinical-workflow-phone", tehranDate, hash, reference])).rows[0].id;
    const appointmentId = await insertAppointment("2026-10-13", "clinical-workflow-1", "clinical-workflow-ref-1");
    const otherAppointmentId = await insertAppointment("2026-10-14", "clinical-workflow-2", "clinical-workflow-ref-2");
    const records = await import("../src/lib/clinical/records.ts");
    const note = await records.createClinicalNote(f.doctor.scope, { patientId, clinicId: f.a, appointmentId, specialty: "دندان‌پزشکی", body: "یادداشت آغازین" });

    const notesRoute = await import("../src/app/api/clinics/[clinicId]/clinical/notes/route.ts");
    const notesCall = async (method, body, selectedAppointment = appointmentId) => {
      const url = `/api/clinics/${f.a}/clinical/notes?patientId=${patientId}&appointmentId=${selectedAppointment}`;
      const request = method === "GET" ? new Request(`http://localhost:3100${url}`, { headers: { cookie: f.doctor.cookie } }) : f.mutation(url, body, f.doctor.cookie);
      return f.withRequest(request, () => notesRoute[method](request, { params: Promise.resolve({ clinicId: f.a }) }));
    };
    const read = await notesCall("GET", null);
    assert.equal((await read.json()).notes.length, 1);
    assert.equal((await notesCall("PATCH", { noteId: note.id, patientId, appointmentId: otherAppointmentId, body: "اصلاحیه در نوبت اشتباه" }, otherAppointmentId)).status, 403);
    const revision = await notesCall("PATCH", { noteId: note.id, patientId, appointmentId, body: "اصلاحیهٔ مجاز" });
    assert.equal(revision.status, 201);

    const dentalRoute = await import("../src/app/api/clinics/[clinicId]/clinical/dental-chart/route.ts");
    const dentalCall = async (method, body, selectedAppointment = appointmentId, cookie = f.doctor.cookie) => {
      const url = `/api/clinics/${f.a}/clinical/dental-chart?patientId=${patientId}&appointmentId=${selectedAppointment}`;
      const request = method === "GET" ? new Request(`http://localhost:3100${url}`, { headers: { cookie } }) : f.mutation(url, body, cookie);
      return f.withRequest(request, () => dentalRoute[method](request, { params: Promise.resolve({ clinicId: f.a }) }));
    };
    const save = await dentalCall("PUT", { patientId, appointmentId, tooth: { tooth: 11, surface: "occlusal", condition: "caries" } });
    assert.equal(save.status, 200);
    assert.equal((await dentalCall("GET", null)).status, 200);
    assert.equal((await dentalCall("GET", null, otherAppointmentId)).status, 200);
    assert.equal((await dentalCall("PUT", { patientId, appointmentId, teeth: [{ tooth: 11, surface: "occlusal", condition: "healthy" }] })).status, 400, "stale whole-chart payloads are rejected");
    const multiPanelEdits = [
      await dentalCall("PUT", { patientId, appointmentId, tooth: { tooth: 12, surface: "mesial", condition: "restoration" } }, appointmentId),
      await dentalCall("PUT", { patientId, appointmentId: otherAppointmentId, tooth: { tooth: 13, surface: "distal", condition: "crown" } }, otherAppointmentId),
    ];
    assert.deepEqual(multiPanelEdits.map((response) => response.status), [200, 200]);
    assert.equal((await f.d.query("SELECT appointment_id FROM dental_charts WHERE patient_id=$1", [patientId])).rows[0].appointment_id, otherAppointmentId, "second panel persists the distinct authorized encounter");
    const mergedChart = await (await dentalCall("GET", null)).json();
    assert.deepEqual(mergedChart.chart.teeth.map(({ tooth }) => tooth).sort(), [11, 12, 13], "separate panels preserve each tooth edit instead of replacing a stale shared chart snapshot");

    const otherDoctorId = (await f.d.query("INSERT INTO users(email,display_name) VALUES ('general-doctor@test.local','پزشک عمومی') RETURNING id")).rows[0].id;
    await f.d.query("INSERT INTO clinic_memberships(clinic_id,user_id,role) VALUES ($1,$2,'doctor')", [f.a, otherDoctorId]);
    const generalPractitionerId = (await f.d.query("INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty) VALUES ($1,$2,'پزشک عمومی','عمومی') RETURNING id", [f.a, otherDoctorId])).rows[0].id;
    const generalAppointmentId = await insertAppointment("2026-10-15", "clinical-workflow-3", "clinical-workflow-ref-3", generalPractitionerId);
    const sessions = await import("../src/lib/auth/session.ts");
    const session = await sessions.createSession(otherDoctorId);
    const generalScope = await f.withRequest(f.mutation("/test", {}, `${sessions.sessionCookieName()}=${session.token}`), () => f.requireClinicMembership(f.a, ["doctor"]));
    assert.equal((await dentalCall("GET", null, generalAppointmentId, `${sessions.sessionCookieName()}=${session.token}`)).status, 403);
    assert.ok(generalScope);
  } finally { await f.d.close(); }
});

test("assistant draft review is bound to the chosen encounter and assistant summaries hide identifiers", () => {
  const encounterId = "31234567-89ab-4cde-8fab-0123456789ab";
  const result = JSON.parse(execFileSync(process.execPath, ["--import", "tsx", "-e", `const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {AssistantPanel,formatAssistantResult}=require('./src/components/assistant-panel.tsx');const encounterId='${encounterId}';console.log(JSON.stringify({markup:renderToStaticMarkup(React.createElement(AssistantPanel,{clinicId:'clinic',role:'doctor',patientId:'41234567-89ab-4cde-8fab-0123456789ab',appointmentId:encounterId})),summary:formatAssistantResult('available_times',{slots:[{startsAt:'2026-10-19T06:00:00.000Z',branchId:encounterId,serviceId:encounterId}]})}));`], { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } }));
  const markup = result.markup;
  assert.match(markup, /آماده‌سازی برای بازبینی/);
  assert.match(markup, /متن پیشنهادی یادداشت/);
  const source = readFileSync(new URL("../src/components/assistant-panel.tsx", import.meta.url), "utf8");
  assert.match(source, /تأیید و ثبت در پرونده/);
  assert.match(source, /setPendingDraft\(\{ confirmationToken: data\.confirmationToken, body: body \?\? "" \}\)/);
  assert.match(source, /action: "confirm_draft", patientId, appointmentId, body, confirmationToken/);
  const encounterPanel = readFileSync(new URL("../src/components/clinical-encounter-panel.tsx", import.meta.url), "utf8");
  assert.match(encounterPanel, /ثبت اصلاحیه/);
  assert.match(encounterPanel, /چارت دندان‌پزشکی همین نوبت/);
  const summary = result.summary;
  assert.match(summary, /زمان‌های آزاد/);
  assert.doesNotMatch(summary, /31234567-89ab-4cde-8fab-0123456789ab/);
  assert.doesNotMatch(summary, /serviceId|branchId|startsAt/);
});
