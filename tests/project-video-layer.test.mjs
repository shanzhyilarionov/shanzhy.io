import assert from "node:assert/strict";
import test from "node:test";
import { createProjectVideoLayer, getProjectVideoLayer } from "../app/(site)/works/project-video-layer.js";

function setup(t) {
  const callbacks = new Map();
  let nextFrame = 0;
  class Element {
    style = {};
    children = [];
    attributes = new Map();
    append(...children) {
      for (const child of children) {
        child.remove();
        child.parentElement = this;
        this.children.push(child);
      }
    }
    remove() {
      if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
      this.parentElement = null;
    }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    setAttribute(name, value) { this.attributes.set(name, value); }
    removeAttribute(name) { this.attributes.delete(name); }
    getAnimations() { return []; }
  }
  const body = new Element();
  const video = new Element();
  video.pause = t.mock.fn();
  const bounds = { top: 50, left: 100, right: 500, bottom: 350, width: 400, height: 300 };
  const frame = { getBoundingClientRect: () => bounds, visibility: "visible" };
  let inert = false;
  const host = { isConnected: true, getBoundingClientRect: () => bounds, closest: () => inert ? {} : null };
  const mask = { getBoundingClientRect: () => bounds };
  const globals = {
    document: { body, createElement: () => new Element() },
    getComputedStyle: (element) => ({ visibility: element.visibility }),
    requestAnimationFrame: (callback) => { callbacks.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: (id) => callbacks.delete(id),
  };
  let layer;
  t.after(() => { host.isConnected = false; layer.release(); layer.dispose(); });
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  layer = createProjectVideoLayer(video, host, mask, frame);
  const advance = () => {
    const [id, callback] = callbacks.entries().next().value;
    callbacks.delete(id);
    callback();
  };
  return { layer, video, frame, host, callbacks, bounds, advance, setInert: (value) => { inert = value; } };
}

test("the native video remains in the same live layer when retained for a return", (t) => {
  const { layer, video, frame, callbacks } = setup(t);
  const parent = video.parentElement;
  assert.equal(getProjectVideoLayer(frame), layer);
  assert.equal(layer.retain(), layer);
  layer.dispose();
  assert.equal(layer.retained, true);
  assert.equal(video.parentElement, parent);
  assert.equal(parent.parentElement, layer.preview);
  assert.equal(video.pause.mock.callCount(), 0);
  assert.equal(callbacks.size, 0);
});

test("interrupting a return restores projection without pausing or moving the native video", (t) => {
  const { layer, video, callbacks } = setup(t);
  const parent = video.parentElement;
  layer.retain();
  layer.preview.style.transform = "scale(.5)";
  layer.release();
  assert.equal(layer.retained, false);
  assert.equal(layer.preview.style.transform, "none");
  assert.equal(layer.preview.style.width, "400px");
  assert.equal(video.parentElement, parent);
  assert.equal(video.pause.mock.callCount(), 0);
  assert.equal(callbacks.size, 1);
});

test("the player stops only after a retained return releases its unmounted page", (t) => {
  const { layer, video, host, frame, callbacks } = setup(t);
  layer.retain();
  host.isConnected = false;
  layer.dispose();
  assert.equal(video.pause.mock.callCount(), 0);
  layer.release();
  layer.dispose();
  assert.equal(video.pause.mock.callCount(), 1);
  assert.equal(video.parentElement, null);
  assert.equal(layer.preview.parentElement, null);
  assert.equal(getProjectVideoLayer(frame), undefined);
  assert.equal(callbacks.size, 0);
});

test("the projected video follows its source clipping, visibility and inert state", (t) => {
  const { layer, video, frame, bounds, advance, setInert } = setup(t);
  bounds.top = 100;
  bounds.height = 250;
  frame.visibility = "hidden";
  setInert(true);
  advance();
  assert.equal(layer.preview.style.top, "100px");
  assert.equal(layer.preview.style.height, "250px");
  assert.equal(layer.preview.style.visibility, "hidden");
  assert.equal(layer.preview.inert, true);
  assert.equal(video.style.height, "250px");
});
