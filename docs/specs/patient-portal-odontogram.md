# ClinicAI Patient Portal and Interactive Odontogram

## Purpose

Replace the number-only dental chart with an anatomical, FDI-labeled chart that is useful to clinicians and understandable to patients. Let doctors and receptionists update tooth conditions; let each patient securely view their own chart and relevant treatment information. Support password login and event-triggered passwordless access links delivered by n8n.

## Current constraints

- Staff authentication and the shared signed session cookie support only doctor and receptionist roles.
- Patient records have no credentials or patient identity in the session model.
- The patient profile routes are inside the staff-protected route group and expose private staff notes.
- The odontogram is a 32-button FDI grid; chart mutations currently authorize doctors only.
- Treatment records can be queried, but there is no treatment-record creation/completion action or n8n integration.
- Database changes use Drizzle schema and SQL migrations.

## User roles and access

- **Doctor:** view patient charts and edit tooth status and clinical note.
- **Receptionist:** view and edit tooth status and clinical note, as requested; every mutation remains server-authorized and audited.
- **Patient:** sign in with their own credentials or redeem a valid one-time link; view only their own anatomical chart and patient-facing treatment information. Never edit the chart or see staff-only notes, other patients, or staff routes.
- Keep staff and patient login/portal entry points distinct. A patient session must not be accepted as staff by any staff page or action.

## Patient authentication

- Add patient password credentials and patient-aware session identity without conflating patient IDs with staff user IDs.
- Provide a patient login using the patient’s registered contact identifier and password, plus a secure account activation/password-setup flow. The activation details and delivery should use the configured n8n SMS path; do not expose a generated password in the UI or logs.
- For approved workflow events (initially treatment completion), the application creates a cryptographically random, single-use, short-lived token scoped to the intended patient and portal entry. Store only a hash of the token, its expiry, and consumption state. Redeeming it atomically consumes it and creates the normal patient session; invalid, expired, or already-used tokens reveal no patient data.
- The link never identifies the patient by a caller-supplied patient ID. The token is the authorization. It cannot access staff pages, other patients, or mutation actions.
- Proposed initial link lifetime: 30 minutes; session lifetime follows the existing 12-hour clinic session. Make the link lifetime configurable if practical.
- On login/activation and link redemption, use generic failure responses and rate limiting appropriate to the existing stack.

## n8n notification flow

- Add a server-to-server integration using a configured webhook URL and shared secret; fail closed when the secret is absent or invalid.
- The application creates the scoped access token and sends n8n only the SMS recipient, Persian template/event data, and the one-time portal URL. n8n sends the SMS; no SMS provider credentials enter the browser.
- Initially trigger a portal access link when a treatment is recorded as completed. Since no treatment mutation flow exists, add the smallest audited staff-only treatment-completion action needed to produce this event.
- Define bounded timeout/error handling and avoid logging the raw token or unnecessary clinical details. A failed n8n delivery must not silently claim success; the user should see a retryable result.

## Anatomical chart

- Replace the square number grid with a responsive, custom SVG odontogram: upper and lower arches, anatomically shaped individual teeth, permanent FDI numbering, clear right/left orientation, and a visible midline. Use the provided infographic as a layout reference, not as a copied bitmap.
- Show all 32 adult teeth in stable FDI order. Keep Persian RTL page layout while preserving dental/anatomical right-left orientation (never mirror the chart).
- Show condition through both color and distinct shape/marking so meaning is not color-only. Maintain a legend and a selected-tooth state.
- On selection, expose the tooth number, Persian tooth position/name where available, status, and patient-safe treatment summary. Doctor/receptionist get the existing edit panel; patients get read-only details without internal notes.
- Preserve keyboard access, visible focus, accessible labels, touch target usability, and a sensible narrow-screen layout.

## Data and audit

- Keep the current FDI tooth-status vocabulary unless implementation inspection identifies a concrete gap; status and note remain persisted per patient/tooth.
- Add migrations for patient credentials and one-time link records, with patient/expiry/consumption indexes and uniqueness where appropriate.
- Keep patient-visible data access scoped in server queries to the patient identity in the verified session, never a URL-supplied patient ID alone.
- Audit tooth changes and treatment completion under the authenticated staff user. Never put raw access tokens in audit logs.

## Acceptance criteria

1. The chart is a responsive anatomical image-like interactive diagram, not a row of square number buttons, and accurately labels FDI teeth 11–48.
2. A doctor and receptionist can select any tooth and save a status/note; both server actions and audit events identify the staff actor.
3. A patient can only see their own chart and patient-facing treatment data, read-only, through password login or a valid one-time link.
4. Expired, reused, malformed, or wrong-scope links cannot create a session or reveal patient existence/data.
5. Treatment completion requests an SMS through n8n; missing configuration or failed delivery is surfaced without exposing tokens.
6. Existing staff authentication, patient privacy, RTL behavior, and unrelated appointment flows continue to work.
7. Update `IMPLEMENTATION.md` to record the delivered portal/odontogram work and n8n boundary; do not start calendar or AI-assistant phases here.

## Out of scope

- Patient editing of clinical records, diagnoses, notes, or tooth conditions.
- Calendar booking, voice AI, SMS reminders unrelated to the approved treatment-completion access link, and Phase 4+ work.
- Copying the provided infographic as a raster chart asset.

## Open review decisions

- Confirm the proposed 30-minute link validity or choose a different duration.
- Confirm patient activation/password setup through a one-time n8n link.
- Confirm that receptionists may edit tooth status and notes (the latest request says they should be interactive; this spec interprets that as edit access).
