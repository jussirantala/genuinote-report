# Genuinote Report

**[Step-by-step guide with pictures](https://jussirantala.github.io/genuinote-report/guide/)** · **[Open the scanner →](https://jussirantala.github.io/genuinote-report/)**

No installation or account. Use a current desktop browser.

1. Click **Choose folder** and select a folder of music you have permission to analyse. Subfolders are included. Or choose individual files.
2. Keep the tab open. Click a signal category or search by filename or folder. Click a track to see which four parts were checked.
3. **Save report** gives you a searchable HTML file you can open offline. **Save spreadsheet** downloads CSV. Downloads include all current results and relative paths, not just filtered results. Keep them private.

The page downloads the detector and runs it on your device. Some browsers call folder selection “Upload”, but **the scanner sends no music, file names or results to a server**. GitHub Pages serves the site and model. No analytics, streaming services or AI account.

## Deleting files is optional

Use **Choose folder** in desktop Chrome or Edge. Brave, Safari and Firefox may only offer read-only scans. Individual-file selection and downloaded reports are always read-only.

Select files manually or choose **Select all matching** after filtering. Changing search or category clears the selection. Review every path, type DELETE and confirm. Only then will the scanner request write access. Back up your files first: **deletion can bypass the Trash** and propagate to synced devices. Do not edit or move files during deletion. The scanner rechecks each selected file's location, metadata and contents before removal. Changed or inaccessible files are left alone; deletion is per file, not all-or-nothing. Nothing is selected automatically.

## Reading the results

A strong or possible signal is **not proof** of AI generation. A low signal is not proof of human authorship. Don't use results to accuse artists. Genre, mastering, encoding and unfamiliar generators can affect the detector. It cannot reliably identify AI-assisted edits.

The browser decodes at 32 kHz. We average channels to mono and run four separate ten-second excerpts across the inner 80% of a recording. The mean raw model output is compared with the [published thresholds](https://huggingface.co/Boazcohen/genuinote/blob/72118840b69da29f2c0f45768c41710576ec38df/config.json), not converted to an authorship probability. Each file counts separately.

Files shorter than 50 seconds, at least 10 minutes long, over 100 MiB, unreadable, or containing a sampled excerpt below −65 dB RMS are not scored. These conservative exclusions differ from the original scanner. Audio format support depends on the browser. Files over the size limit and files that cannot be read are never deletion candidates.

## Credits

Created by **[@jussi.kiz](https://www.instagram.com/jussi.kiz/) ([DJ J-Kiz](https://soundcloud.com/j-kiz))** · [KizLab Tampere](https://kizlab.fi/)

Independent project using [Genuinote by Boaz Cohen](https://github.com/BoazCohenJ/Genuinote). The [unmodified model](https://huggingface.co/Boazcohen/genuinote) is licensed under Apache 2.0. [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) runs inference. Third-party notices and licenses ship with the website. No training material, music or reports are included.

[Virada Studio](https://virada.studio/) · DJ software for live remixing. Coming soon.

---

For contributors: Node 22+, `npm ci --ignore-scripts`, `npm test`, `npm run build`. Serve `dist/` on localhost or HTTPS. The build downloads and verifies pinned model weights and runtime notices; only the generated site is deployed.
