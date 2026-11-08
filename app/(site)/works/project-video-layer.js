const layers = new WeakMap();

export function getProjectVideoLayer(frame) {
  return layers.get(frame);
}

export function createProjectVideoLayer(video, host, mask, frame) {
  const preview = document.createElement("div");
  const clippingFrame = document.createElement("div");
  const originalStyle = video.getAttribute("style");
  let retained = false;
  let disposed = false;
  let animationFrame;
  let previousGeometry;
  Object.assign(preview.style, { position: "fixed", overflow: "hidden", zIndex: "1", pointerEvents: "none" });
  Object.assign(clippingFrame.style, { position: "absolute", inset: "0", overflow: "hidden" });
  clippingFrame.append(video);
  preview.append(clippingFrame);
  document.body.append(preview);

  const update = () => {
    if (retained || disposed) return;
    const bounds = frame.getBoundingClientRect();
    const maskBounds = mask.getBoundingClientRect();
    const mediaBounds = host.getBoundingClientRect();
    const top = Math.max(bounds.top, maskBounds.top);
    const left = Math.max(bounds.left, maskBounds.left);
    const width = Math.max(0, Math.min(bounds.right, maskBounds.right) - left);
    const height = Math.max(0, Math.min(bounds.bottom, maskBounds.bottom) - top);
    const visibility = getComputedStyle(frame).visibility;
    const inert = Boolean(host.closest("[inert]"));
    const geometry = [top, left, width, height, mediaBounds.top, mediaBounds.left, mediaBounds.width, mediaBounds.height, visibility, inert].join();
    if (geometry !== previousGeometry) {
      previousGeometry = geometry;
      preview.inert = inert;
      Object.assign(preview.style, { top: `${top}px`, left: `${left}px`, width: `${width}px`, height: `${height}px`, visibility });
      Object.assign(video.style, {
        position: "absolute", top: `${mediaBounds.top - top}px`, left: `${mediaBounds.left - left}px`,
        width: `${mediaBounds.width}px`, height: `${mediaBounds.height}px`,
        maxWidth: "none", maxHeight: "none", objectFit: "cover", transform: "none",
        pointerEvents: "auto",
      });
    }
    animationFrame = requestAnimationFrame(update);
  };

  const layer = {
    video,
    preview,
    clippingFrame,
    get retained() { return retained; },
    retain() {
      cancelAnimationFrame(animationFrame);
      retained = true;
      return layer;
    },
    release() {
      retained = false;
      if (!host.isConnected) {
        layer.dispose();
        return;
      }
      preview.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
      preview.removeAttribute("data-project-return");
      preview.removeAttribute("aria-hidden");
      preview.inert = false;
      Object.assign(preview.style, { transform: "none", zIndex: "1", willChange: "auto" });
      Object.assign(clippingFrame.style, { width: "100%", height: "100%", transform: "none", willChange: "auto" });
      video.style.willChange = "auto";
      previousGeometry = undefined;
      update();
    },
    dispose() {
      if (retained || disposed) return;
      disposed = true;
      cancelAnimationFrame(animationFrame);
      video.pause();
      video.remove();
      preview.remove();
      if (originalStyle === null) video.removeAttribute("style");
      else video.setAttribute("style", originalStyle);
      if (layers.get(frame) === layer) layers.delete(frame);
    },
  };
  layers.set(frame, layer);
  update();
  return layer;
}
