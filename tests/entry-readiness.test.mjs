import assert from "node:assert/strict";
import test from "node:test";
import { waitForEntryResource } from "../components/entry-readiness.js";
import { motion } from "../styles/animations.mjs";

function setup(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const callbacks = new Map();
  let id = 0;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      setTimeout(callback, delay) {
        callbacks.set(++id, { callback, delay });
        return id;
      },
      clearTimeout(timer) { callbacks.delete(timer); },
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else delete globalThis.window;
  });
  return callbacks;
}

test("ready resources release their entry gate and cancel the deadline", async (t) => {
  const callbacks = setup(t);
  assert.equal(await waitForEntryResource(Promise.resolve()), "ready");
  assert.equal(callbacks.size, 0);
});

test("failed resources release the entry gate without waiting for the deadline", async (t) => {
  const callbacks = setup(t);
  assert.equal(await waitForEntryResource(Promise.reject(new Error("offline"))), "error");
  assert.equal(callbacks.size, 0);
});

test("stalled downloads release the entry gate at the deadline and can finish afterward", async (t) => {
  const callbacks = setup(t);
  let finish;
  let downloaded = false;
  const resource = new Promise((resolve) => { finish = resolve; }).then(() => { downloaded = true; });
  const ready = waitForEntryResource(resource);
  await Promise.resolve();
  assert.equal(downloaded, false);
  assert.equal(callbacks.size, 1);
  const timer = [...callbacks.values()][0];
  assert.equal(timer.delay, motion.loadingResourceTimeout);
  timer.callback();
  assert.equal(await ready, "timeout");
  assert.equal(callbacks.size, 0);
  finish();
  await resource;
  assert.equal(downloaded, true);
  assert.equal(await ready, "timeout");
});

test("unmounting releases the deadline and abort listener", async (t) => {
  const callbacks = setup(t);
  const controller = new AbortController();
  const remove = t.mock.method(controller.signal, "removeEventListener");
  const ready = waitForEntryResource(new Promise(() => {}), { signal: controller.signal });
  controller.abort();
  assert.equal(await ready, "aborted");
  assert.equal(callbacks.size, 0);
  assert.equal(remove.mock.callCount(), 1);
});

test("an already aborted entry does not schedule a deadline or leak a rejected resource", async (t) => {
  const callbacks = setup(t);
  const controller = new AbortController();
  controller.abort();
  assert.equal(await waitForEntryResource(Promise.reject(new Error("offline")), {
    signal: controller.signal,
  }), "aborted");
  assert.equal(callbacks.size, 0);
});
