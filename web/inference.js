import * as ort from './ort.wasm.min.mjs';
import { SIZE } from './analysis.js';

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
let session;
self.onmessage = async ({ data }) => {
  try {
    if (data === 'load') {
      session = await ort.InferenceSession.create(new URL('./model.onnx', import.meta.url).href,
        { executionProviders: ['wasm'] });
      self.postMessage('ready');
      return;
    }
    const values = [];
    for (const clip of data) {
      const input = new ort.Tensor('float32', clip, [1, SIZE]);
      const { logit } = await session.run({ audio: input });
      values.push(logit.data[0]);
      logit.dispose();
      input.dispose();
    }
    self.postMessage(values);
  } catch {
    self.postMessage('error');
  }
};
