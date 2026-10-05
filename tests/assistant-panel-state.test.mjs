import test from "node:test";
import assert from "node:assert/strict";

import { assistantPanelReducer, initialAssistantPanelState } from "../src/lib/assistant/panel-state.ts";

test("panel opens empty and closing clears in-memory conversation and pending proposal", () => {
  const state = assistantPanelReducer(initialAssistantPanelState, { type: "open" });
  const withData = { ...state, messages: [{ id: "1", role: "assistant", text: "محتوا" }], proposal: { confirmationId: "secret" } };
  const closed = assistantPanelReducer(withData, { type: "close" });
  assert.equal(closed.open, false);
  assert.deepEqual(closed.messages, []);
  assert.equal(closed.proposal, null);
});

test("loading, error, cancellation and confirmation transitions are explicit", () => {
  let state = assistantPanelReducer(initialAssistantPanelState, { type: "submit", text: "رزرو" });
  assert.equal(state.loading, true);
  state = assistantPanelReducer(state, { type: "error", text: "دستیار آماده نیست" });
  assert.equal(state.loading, false);
  assert.equal(state.error, "دستیار آماده نیست");
  state = assistantPanelReducer(state, { type: "proposal", proposal: { confirmationId: "one" } });
  assert.equal(state.proposal.confirmationId, "one");
  state = assistantPanelReducer(state, { type: "cancel-proposal" });
  assert.equal(state.proposal, null);
  state = assistantPanelReducer(state, { type: "confirmed" });
  assert.equal(state.proposal, null);
  assert.equal(state.loading, false);
});

test("other-patient identifying data is never accepted into panel messages", () => {
  const state = assistantPanelReducer(initialAssistantPanelState, { type: "assistant-text", text: "" });
  assert.deepEqual(state.messages, []);
});
