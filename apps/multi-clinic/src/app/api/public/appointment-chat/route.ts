import { basicChatReply, parseChatInput, replyForIntent } from '@/lib/public-assistant/conversation';
import { getPublicChatConfig, interpretPublicChat } from '@/lib/public-assistant/chat-provider';
import { genericFailure, isSameOriginMutation, readJsonObject } from '@/lib/http';
import { canAttemptRateLimitedRequest, consumeAuthRateLimit } from '@/lib/auth/rate-limit';
import { acquireProviderLease } from '@/lib/assistant/provider-limits';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-store' };
export async function GET() {
 return Response.json({ configured: Boolean(getPublicChatConfig()), mode: getPublicChatConfig() ? 'available' : 'basic' }, {headers});
}
export async function POST(request: Request) {
 if (!isSameOriginMutation(request)) return genericFailure(403);
 const body = await readJsonObject(request, 6_000);
 const input = body ? parseChatInput(body) : null;
 if (!input) return genericFailure();
 const fallback = basicChatReply(input.message);
 const config = getPublicChatConfig();
 if (!config) return Response.json({...fallback,mode:'basic'}, {headers});
 // Greetings, medical redirects and static help need no external processing.
 if (fallback.intent !== 'search') return Response.json({...fallback,mode:'basic'}, {headers});
 try {
  if (!(await canAttemptRateLimitedRequest(request,{scope:'public_chat_ip',maximum:20,windowMs:3_600_000})) ||
      !(await consumeAuthRateLimit({scope:'public_chat_hour',identifier:'public_chat',maximum:100,windowMs:3_600_000})) ||
      !(await consumeAuthRateLimit({scope:'public_chat_day',identifier:'public_chat',maximum:500,windowMs:86_400_000}))) {
   return Response.json({...fallback,mode:'basic',notice:'هوش مصنوعی فعلاً پرمشغله است؛ جست‌وجوی ساده در دسترس است.'},{headers});
  }
  const lease = await acquireProviderLease({actor:{kind:'public',identifier:'appointment_chat'},operation:'public_chat',payload:JSON.stringify(input),signal:request.signal});
  if (!lease.ok) return Response.json({...fallback,mode:'basic',notice:'هوش مصنوعی فعلاً پرمشغله است؛ جست‌وجوی ساده در دسترس است.'},{headers});
  try {
   const result = await interpretPublicChat(input,config,{signal:lease.signal});
   return Response.json({...result,reply:replyForIntent(result.intent),mode:'connected'},{headers});
  } finally { await lease.release(); }
 } catch {
  return Response.json({...fallback,mode:'basic',notice:'اتصال هوش مصنوعی برقرار نشد؛ جست‌وجوی ساده همچنان کار می‌کند.'},{headers});
 }
}
