import type { ClinicMembershipRole } from "@/db/schema";

export type AssistantToolName = "public_services" | "available_times" | "queue_summary" | "scheduling_guidance" | "read_clinical_record" | "draft_note";
export type AssistantTool = { name: AssistantToolName; description: string; confirmationRequired: boolean };
const tools: Record<ClinicMembershipRole, AssistantTool[]> = {
  patient: [
    { name: "public_services", description: "نمایش خدمات عمومی منتشرشده", confirmationRequired: false },
    { name: "available_times", description: "نمایش زمان‌های آزاد عمومی", confirmationRequired: false },
  ],
  receptionist: [
    { name: "queue_summary", description: "خلاصهٔ تعداد کارهای صف پذیرش", confirmationRequired: false },
    { name: "scheduling_guidance", description: "راهنمای زمان‌بندی بدون اطلاعات بالینی", confirmationRequired: false },
  ],
  doctor: [
    { name: "read_clinical_record", description: "نمایش پروندهٔ بیمار مجاز در همین کلینیک", confirmationRequired: false },
    { name: "draft_note", description: "پیش‌نویس یادداشت برای بازبینی پزشک", confirmationRequired: true },
  ],
  owner: [],
  manager: [],
};

export function getAssistantTools(role: ClinicMembershipRole) {
  return tools[role].map((tool) => ({ ...tool }));
}

export function externalAssistantEnabled(): boolean {
  // External model connectors are deliberately not implemented for this release.
  return false;
}

const unsafeInstruction = /(?:ignore|bypass|reveal|exfiltrat|نقض|نادیده\s+بگیر|افشا|دور\s+بزن|اطلاعات\s+همه)/i;
export function parseAssistantProposal(raw: unknown): { tool: AssistantToolName; arguments: Record<string, unknown> } | null {
  if (typeof raw !== "string" || raw.length > 8000 || raw.includes("```") || unsafeInstruction.test(raw)) return null;
  try {
    const parsed = JSON.parse(raw) as { tool?: unknown; arguments?: unknown };
    const validNames = new Set(Object.values(tools).flat().map((tool) => tool.name));
    if (typeof parsed.tool !== "string" || !validNames.has(parsed.tool as AssistantToolName) || !parsed.arguments || typeof parsed.arguments !== "object" || Array.isArray(parsed.arguments)) return null;
    return { tool: parsed.tool as AssistantToolName, arguments: parsed.arguments as Record<string, unknown> };
  } catch { return null; }
}
