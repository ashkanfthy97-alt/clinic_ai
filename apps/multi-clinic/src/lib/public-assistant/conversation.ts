export type ChatIntent = 'greeting' | 'search' | 'booking' | 'insurance' | 'medical' | 'clarify';
export type ChatInterpretation = { intent: ChatIntent; query: string };
export type ChatInput = { message: string; history: string[] };
const intents: ChatIntent[] = ['greeting', 'search', 'booking', 'insurance', 'medical', 'clarify'];
function safeText(value: unknown): value is string {
 if (typeof value !== 'string' || !value.trim() || value.length > 200) return false;
 const normalized = value.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
 return !/@|https?:|[\u0000-\u001f]|(?:\d[\s()+-]*){7,}/i.test(normalized);
}
export function parseChatInput(value: Record<string, unknown>): ChatInput | null {
 const history = value.history ?? [];
 if (value.consent !== true || !safeText(value.message) || !Array.isArray(history) || history.length > 4 || !history.every(safeText)) return null;
 return { message: value.message.trim(), history: history.map(item => item.trim()) };
}
export function parseChatInterpretation(value: unknown): ChatInterpretation | null {
 if (!value || typeof value !== 'object') return null;
 const data = value as Record<string, unknown>;
 if (!intents.includes(data.intent as ChatIntent) || typeof data.query !== 'string' || data.query.length > 120 || (data.query && !safeText(data.query))) return null;
 return { intent: data.intent as ChatIntent, query: data.query.trim() };
}
export function replyForIntent(intent: ChatIntent): string {
 switch (intent) {
  case 'greeting': return 'سلام! خوش آمدید 👋 نام پزشک، مطب یا تخصص موردنظرتان را بگویید تا در فهرست واقعی جست‌وجو کنیم.';
  case 'booking': return 'پزشک و خدمت را انتخاب کنید؛ سپس تاریخ مراجعه را مشخص کنید تا ظرفیت واقعی بررسی شود. برای ثبت نهایی نوبت باید وارد حساب شوید و شماره و بیمه را تأیید کنید.';
  case 'insurance': return 'بیمه‌های طرف قرارداد در معرفی مطب و فیلتر جست‌وجوی کلینیک‌ها نمایش داده می‌شوند. هنگام رزرو بیمهٔ خود را انتخاب کنید؛ پوشش و هزینهٔ نهایی را با مطب بررسی کنید.';
  case 'medical': return 'این دستیار برای جست‌وجو و رزرو نوبت است و مشاورهٔ پزشکی، تشخیص یا توصیهٔ دارویی ارائه نمی‌کند. برای انتخاب نوبت، نام پزشک یا تخصص را بنویسید.';
  case 'clarify': return 'برای راهنمایی دقیق‌تر، نام مطب، پزشک یا تخصص را بنویسید. می‌توانم دربارهٔ مراحل رزرو و انتخاب بیمه هم راهنمایی کنم.';
  default: return 'پزشک و خدمت را از نتیجه‌های واقعی فهرست انتخاب کنید؛ وقت‌های آزاد پس از انتخاب تاریخ مستقیماً از برنامهٔ مطب بررسی می‌شوند.';
 }
}
export function basicChatReply(message: string): ChatInterpretation & { reply: string } {
 const text = message.trim();
 const intent: ChatIntent = /درد|دارو|تشخیص|درمانم|علائم/.test(text) ? 'medical' : /بیمه/.test(text) ? 'insurance' : /^(سلام|درود|سلام خوبی|سلام!)[!؟\s]*$/.test(text) ? 'greeting' : /چطور.*رزرو|چگونه.*نوبت|مراحل.*رزرو/.test(text) ? 'booking' : 'search';
 return { intent, query: intent === 'search' ? text : '', reply: replyForIntent(intent) };
}
