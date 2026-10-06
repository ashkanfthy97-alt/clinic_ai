import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const flush = () => new Promise(resolve => setImmediate(resolve));

// Run the real client hook with controlled effects and external browser resources.
// This exercises its lifecycle without a microphone, browser, provider, or network.
function harness({ permission, closing, request } = {}) {
  const effects = [], cleanups = [], tracks = [], contexts = [], nodes = [], audios = [], urls = new Set(), calls = [], transcripts = [], actions = [];
  let mounted = true;
  const react = {
    useRef: value => ({ current: value }), useCallback: fn => fn,
    useReducer: (_reducer, state) => [state, action => { actions.push({ action, mounted }); }],
    useEffect: fn => effects.push(fn),
  };
  function stream() { const track = { stopped: false, stop() { this.stopped = true; } }; tracks.push(track); return { getTracks: () => [track] }; }
  class Context {
    sampleRate = 48000; state = 'running'; destination = {};
    constructor() { contexts.push(this); }
    node() { const node = { connected: false, gain: { value: 1 }, connect() { this.connected = true; }, disconnect() { this.connected = false; } }; nodes.push(node); return node; }
    createMediaStreamSource() { return this.node(); }
    createScriptProcessor() { return this.node(); }
    createGain() { return this.node(); }
    async close() { this.state = 'closed'; if (closing) await closing.promise; }
  }
  class Audio {
    constructor(src) { this.src = src; this.paused = false; audios.push(this); }
    pause() { this.paused = true; }
    async play() {}
  }
  const globals = { Blob, Float32Array, ArrayBuffer, DataView, AbortController, Audio, AudioContext: Context,
    navigator: { mediaDevices: { getUserMedia: () => permission ? permission.promise : Promise.resolve(stream()) } },
    window: { AudioContext: Context },
    URL: { createObjectURL() { const url = `blob:${urls.size}`; urls.add(url); return url; }, revokeObjectURL(url) { urls.delete(url); } },
    fetch: async (url, options) => { calls.push({ url, options }); if (request) return request.promise; return { ok: true, json: async () => ({ ok: true, text: 'hello' }), blob: async () => new Blob(['audio']) }; },
  };
  const compiled = { exports: {} };
  const source = fs.readFileSync(new URL('../src/components/assistant/use-assistant-voice.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { ...globals, module: compiled, exports: compiled.exports, require: id => id === 'react' ? react : { assistantVoiceReducer: () => {}, initialAssistantVoiceState: { status: 'idle' } } });
  const voice = compiled.exports.useAssistantVoice(text => transcripts.push(text));
  effects.forEach(fn => { const cleanup = fn(); if (cleanup) cleanups.push(cleanup); });
  return { voice, tracks, contexts, nodes, audios, urls, calls, transcripts, actions, stream,
    unmount() { mounted = false; cleanups.forEach(fn => fn()); },
    assertReleased() { assert.ok(tracks.every(t => t.stopped), 'all microphone tracks stop'); assert.ok(contexts.every(c => c.state === 'closed'), 'all audio contexts close'); assert.ok(nodes.every(n => !n.connected), 'all audio nodes disconnect'); assert.equal(urls.size, 0); },
  };
}

test('unmount releases recording resources', async () => {
  const h = harness(); await h.voice.start(); h.unmount(); await flush(); h.assertReleased();
  assert.equal(h.calls.length, 0);
});

// Exercise the launcher's real registered Escape handler and panel close callback.
// Its state transition removes the panel; the harness applies that removal's effects.
for (const action of ['Escape', 'close']) test(`${action} removes the panel and releases microphone resources`, async () => {
  const h = harness(); await h.voice.start();
  const handlers = new Map();
  const react = { useState: () => [true, open => { if (!open) h.unmount(); }], useRef: () => ({ current: null }), useEffect: fn => fn() };
  const compiled = { exports: {} };
  const source = fs.readFileSync(new URL('../src/components/assistant/assistant-launcher.tsx', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { module: compiled, exports: compiled.exports, window: { addEventListener: (event, fn) => handlers.set(event, fn), removeEventListener: event => handlers.delete(event) },
      require: id => id === 'react' ? react : id === 'react/jsx-runtime' ? { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) } : { AssistantPanel: 'panel', Button: 'button', t: { assistant: { launch: 'launch' } } } });
  const tree = compiled.exports.AssistantLauncher({ voiceEnabled: true });
  if (action === 'Escape') handlers.get('keydown')({ key: 'Escape' }); else tree.props.children[0].props.onClose();
  await flush(); h.assertReleased(); assert.equal(h.calls.length, 0);
});

for (const action of ['cancel', 'unmount']) test(`${action} invalidates pending microphone permission`, async () => {
  const permission = deferred(), h = harness({ permission }); const started = h.voice.start();
  if (action === 'cancel') await h.voice.cancel(); else h.unmount();
  permission.resolve(h.stream()); await started; h.assertReleased();
  assert.equal(h.contexts.length, 0, 'late permission never starts capture');
  assert.equal(h.actions.filter(a => a.action.type === 'recording').length, 0);
});

test('close/cancel during context shutdown prevents transcription upload', async () => {
  const closing = deferred(), h = harness({ closing }); await h.voice.start(); const stopped = h.voice.stop();
  await h.voice.cancel(); closing.resolve(); await stopped;
  assert.equal(h.calls.length, 0, 'cancelled audio is never uploaded'); assert.deepEqual(h.transcripts, []); h.assertReleased();
});

test('unmount aborts transcription and ignores a late successful response', async () => {
  const request = deferred(), h = harness({ request }); await h.voice.start(); const stopped = h.voice.stop(); await flush();
  h.unmount(); assert.equal(h.calls[0].options.signal.aborted, true);
  request.resolve({ ok: true, json: async () => ({ ok: true, text: 'late transcript' }) }); await stopped;
  assert.deepEqual(h.transcripts, []); h.assertReleased();
});

test('repeated start/cancel cycles release resources and playback URLs', async () => {
  const h = harness();
  for (let i = 0; i < 3; i++) { await h.voice.start(); await h.voice.cancel(); h.assertReleased(); }
  await h.voice.speak('reply'); h.unmount(); await flush(); h.assertReleased();
  assert.ok(h.audios.every(a => a.paused && a.src === ''));
});

test('unmount aborts pending synthesis and prevents late playback', async () => {
  const request = deferred(), h = harness({ request }); const speaking = h.voice.speak('reply');
  h.unmount(); assert.equal(h.calls[0].options.signal.aborted, true);
  request.resolve({ ok: true, blob: async () => new Blob(['late']) }); await speaking;
  assert.equal(h.audios.length, 0); h.assertReleased();
});

test('starting twice releases previous capture before starting another', async () => {
  const h = harness(); await h.voice.start(); await h.voice.start();
  assert.equal(h.tracks[0].stopped, true); assert.equal(h.contexts[0].state, 'closed');
  assert.equal(h.tracks[1].stopped, false);
  await h.voice.cancel(); h.assertReleased();
});

test('a closed panel cannot start new recording or playback from late assistant callbacks', async () => {
  const h = harness(); h.unmount(); await h.voice.start(); await h.voice.speak('late assistant reply');
  assert.equal(h.tracks.length, 0); assert.equal(h.calls.length, 0); assert.equal(h.actions.length, 0);
});
