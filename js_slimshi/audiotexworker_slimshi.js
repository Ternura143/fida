/* Makes the sound textures off the main thread (each takes 5-120 ms to synthesise), so the
   first fish of a session never costs a frame. The sound module asks by name and sample rate;
   the samples come back as a transferred Float32Array. */

import { TEXTURES } from './audiotex_slimshi.js';

self.onmessage = (e) => {
  const { name, sr } = e.data;
  const make = TEXTURES[name];
  if (!make) return;
  const x = make(sr);
  self.postMessage({ name, sr, x }, [x.buffer]);
};
