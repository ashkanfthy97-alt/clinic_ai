import test from 'node:test';
import assert from 'node:assert/strict';
import { getPublicChatConfig, interpretPublicChat } from '../src/lib/public-assistant/chat-provider.ts';
import { basicChatReply, parseChatInput } from '../src/lib/public-assistant/conversation.ts';

const env = { PUBLIC_CHAT_PROVIDER: 'openai-compatible', PUBLIC_CHAT_ENDPOINT: 'https://provider.example/v1/chat/completions', PUBLIC_CHAT_ALLOWED_HOST: 'provider.example', PUBLIC_CHAT_API_KEY: 'test-only-key', PUBLIC_CHAT_MODEL: 'test-model' };
test('public chat disabled by default and rejects unsafe or mismatched configured destinations', () => {
 assert.equal(getPublicChatConfig({}), null);
 for (const endpoint of ['http://provider.example/v1', 'https://localhost/v1', 'https://127.0.0.1/v1', 'https://user:password@provider.example/v1', 'https://provider.example:8443/v1', 'https://other.example/v1']) {
  assert.equal(getPublicChatConfig({...env,PUBLIC_CHAT_ENDPOINT:endpoint}), null);
 }
 assert.equal(getPublicChatConfig(env)?.model, 'test-model');
});
test('chat input bounds context, requires external consent and rejects contact details', () => {
 assert.equal(parseChatInput({message:'سلام',consent:false}),null);
 assert.equal(parseChatInput({message:'۰۹۱۲۳۴۵۶۷۸۹',consent:true}),null);
 assert.equal(parseChatInput({message:'a@example.com',consent:true}),null);
 assert.equal(parseChatInput({message:'x'.repeat(201),consent:true}),null);
 assert.equal(parseChatInput({message:'سلام',consent:true,history:Array(5).fill('سلام')}),null);
 assert.deepEqual(parseChatInput({message:'دندان می‌خواهم',consent:true,history:['سلام']}),{message:'دندان می‌خواهم',history:['سلام']});
});
test('compatible provider sends only bounded user context, disables redirects and validates structured intent', async () => {
 let captured;
 const config=getPublicChatConfig(env);
 const result=await interpretPublicChat({message:'همان دکتر دندان',history:['دندان']},config,{fetchImpl:async(url,init)=>{captured={url,init};return Response.json({choices:[{message:{content:JSON.stringify({intent:'search',query:'دندان'})}}]});}});
 assert.deepEqual(result,{intent:'search',query:'دندان'});
 assert.equal(captured.init.redirect,'error');
 const body=JSON.parse(captured.init.body);
 assert.equal(body.max_tokens,180);assert.equal(body.messages.length,3);assert.equal(body.stream,false);
 assert.equal(body.messages.some(message=>message.content.includes('test-only-key')),false);
 assert.equal('tools' in body,false);
});
test('provider prose, invented times and oversized responses cannot become a patient reply',async()=>{
 const config=getPublicChatConfig(env);
 for(const content of ['ساعت ۱۰ وقت دارید',JSON.stringify({intent:'book',query:'دندان'}),JSON.stringify({intent:'search',query:'x'.repeat(121)}),'x'.repeat(17000)]){
  await assert.rejects(interpretPublicChat({message:'دندان',history:[]},config,{fetchImpl:async()=>Response.json({choices:[{message:{content}}]})}));
 }
 assert.match(basicChatReply('سلام').reply,/سلام/);
 assert.equal(basicChatReply('دندان').intent,'search');
 assert.match(basicChatReply('بیمه').reply,/بیمه/);
 assert.match(basicChatReply('درد دارم').reply,/مشاورهٔ پزشکی/);
});
