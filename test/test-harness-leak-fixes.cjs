// Shared fix for the two real, independent leaks that force `--test-force-exit` in package.json's
// "test" script (first diagnosed 2026-07-28/29). Both root causes were confirmed by direct
// reproduction outside node:test before this file was written — see the empirical trace in this
// session's chat log, not just the original stack-trace finding.
//
// Required by the three test files that mount React inside jsdom via an esbuild-bundled entry
// (ui-smoke.test.js, drsp-card.test.js, drsp-insights-render.test.js) — the only files in this
// directory that import React/createRoot at all.
//
// LEAK 1 — React's MessageChannel-per-act() call.
// esbuild's ESM bundle gives every bundled CommonJS module a fake `module` object with no
// `.require`. React's `act()` tries `module.require('timers').setImmediate` to get Node's real
// timer; that throws under esbuild's stub, so React falls back to `new MessageChannel()` — a
// fresh one on every single `act()` call, never closed. Fix: wrap `MessageChannel` to remember
// each port's sibling, then close both ports the moment `.onmessage` actually fires (plain
// `.unref()` on the port doesn't work — assigning `.onmessage` re-refs it).
const { MessagePort } = require('worker_threads');
const portSiblingOf = new WeakMap();

if (typeof globalThis.MessageChannel === 'function' && !globalThis.MessageChannel.__dashtanPatched) {
  const OriginalMessageChannel = globalThis.MessageChannel;
  class PatchedMessageChannel extends OriginalMessageChannel {
    constructor(...args) {
      super(...args);
      portSiblingOf.set(this.port1, this.port2);
      portSiblingOf.set(this.port2, this.port1);
    }
  }
  PatchedMessageChannel.__dashtanPatched = true;
  globalThis.MessageChannel = PatchedMessageChannel;
}

const onmessageDescriptor = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
if (onmessageDescriptor && onmessageDescriptor.set && !onmessageDescriptor.set.__dashtanPatched) {
  const originalSet = onmessageDescriptor.set;
  function patchedOnmessageSetter(handler) {
    const wrapped = typeof handler !== 'function' ? handler : function closeAfterHandling(...args) {
      try {
        return handler.apply(this, args);
      } finally {
        this.close();
        const sibling = portSiblingOf.get(this);
        if (sibling) sibling.close();
      }
    };
    originalSet.call(this, wrapped);
  }
  patchedOnmessageSetter.__dashtanPatched = true;
  Object.defineProperty(MessagePort.prototype, 'onmessage', { ...onmessageDescriptor, set: patchedOnmessageSetter });
}

// LEAK 2 — esbuild's persistent-service sockets.
// esbuild's Node API keeps a long-lived connection to its background Go service to avoid
// re-spawning a process on every `.build()` call. That connection's two sockets stay ref'd for
// the life of the process regardless of how many times `.build()` is called (confirmed: flat at
// 2 sockets whether it's called once or five times in the same process) — `esbuild.stop()` does
// NOT release them, confirmed by waiting 2s after calling it and re-checking `_getActiveHandles()`.
// A plain top-level `process.on('beforeExit', ...)` cannot fix this: 'beforeExit' only fires once
// the event loop has no ref'd work left, and a ref'd socket is exactly the kind of work that
// prevents it from firing in the first place — confirmed by direct A/B test (unref'ing manually
// right after all builds finish exits cleanly; relying on 'beforeExit' to do the same unref never
// fires at all). So each test file must call this exported function itself, from its own node:test
// `after()` hook, at the one point it actually knows every `.build()` call for that file is done.
function closeEsbuildSockets() {
  for (const handle of process._getActiveHandles()) {
    if (handle && handle.constructor && handle.constructor.name === 'Socket' && typeof handle.unref === 'function') {
      handle.unref();
    }
  }
}

module.exports = { closeEsbuildSockets };
