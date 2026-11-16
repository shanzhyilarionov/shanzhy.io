import { motion } from "../styles/animations.mjs";

export function waitForEntryResource(resource, {
  timeout = motion.loadingResourceTimeout,
  signal,
} = {}) {
  return new Promise((resolve) => {
    let timer;
    let settled = false;
    const finish = (status) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      resolve(status);
    };
    const abort = () => finish("aborted");

    Promise.resolve(resource).then(() => finish("ready"), () => finish("error"));
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort, { once: true });
    timer = window.setTimeout(() => finish("timeout"), timeout);
  });
}
