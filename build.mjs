import { createHash } from 'node:crypto';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';

await mkdir('dist/guide', { recursive: true });
for (const name of ['index.html', 'guide.css', 'choose.png', 'results.png', 'select.png']) {
  await copyFile('web/guide/' + name, 'dist/guide/' + name);
}
for (const name of ['index.html', 'style.css', 'app.js', 'inference.js', 'analysis.js', 'files.js', 'report.js', 'mark.svg', 'credits.txt']) {
  await copyFile('web/' + name, 'dist/' + name);
}
for (const name of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  await copyFile('node_modules/onnxruntime-web/dist/' + name, 'dist/' + name);
}

async function verified(url, file, hash) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(file + ': HTTP ' + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error(file + ': checksum mismatch');
  await writeFile('dist/' + file, bytes);
  console.log('Verified', file, bytes.length);
}

const model = 'https://huggingface.co/Boazcohen/genuinote/resolve/72118840b69da29f2c0f45768c41710576ec38df/';
const ort = 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/';
await verified(model + 'model.onnx', 'model.onnx', '431f1ff3774f2f87a4ad1d7faadd8020a2109052b835086b00f4bc4b9ba5b6c0');
await verified(ort + 'LICENSE', 'ort-license.txt', '2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c');
await verified(ort + 'ThirdPartyNotices.txt', 'ort-notices.txt', '143764b952fdb1a7c69ce653bfba74a7744d6a8a573bfb73e235fba356c83de3');
await copyFile('licenses/Apache-2.0.txt', 'dist/Apache-2.0.txt');
