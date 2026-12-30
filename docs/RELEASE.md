# CutFrame AI • implementation report

## Architecture and capability matrix

| Phase | Implemented and checked | Open work |
| --- | --- | --- |
| 1. Audit | Baseline tests and repository audit in ROADMAP.md | Replace shared browser globals progressively |
| 2. Workspace | Three modes share one sequence. Welcome screen and grading inspector opened in Chrome | Mobile acceptance testing, resize handles |
| 3. Timeline | Clip ranges, undo, trim, split, order, markers and linked overlays | Independent audio lanes, multicam and nested sequences |
| 4. Media | Browser recording and separate FFmpeg pipeline. Local server test decoded H.264 and AAC | Long-input stress test, exact frame parity |
| 5. Effects | Per-clip canvas filters, fades, linear zoom, transforms, picture in picture. Decoded FFmpeg samples confirmed overlay and monochrome | Browser-only motion, opacity and sepia. FFmpeg colour, fade and caption layout differ |
| 6. Persistence | Named drafts, optional IndexedDB originals, up to five earlier snapshots. Browser smoke test reloaded stored files | No hosted authentication or cloud storage |
| 7. Speech | Browser Whisper and optional offline transcription, transcript cuts, SRT/VTT/TXT/JSON | Speech inference unverified here. No diarisation |
| 8. Search | Tested keyword weighting. Optional on-device MiniLM reranking on first 1,000 text entries | Model download unverified. No visual embeddings or generative answers |
| 9. Instructions | Known commands build a reversible proposal. Reviewed and applied in Chrome | No open-ended LLM agent or per-step approval |
| 10. Magic Edit | 38 seconds to 19 seconds verified. Three pacing options. Shorts are sequential vertical excerpts | No tracked subject crop or virality prediction |
| 11. Analysis | Frame change, contrast, timed text and audio heuristics | No identity, object or face tracking |
| 12. History | Named local recovery and version selection | No multi-user collaboration |
| 13. Performance | Timeline duration reused per render. Browser and Python measurements below | Proxies, long-form and frame-rate benchmarks |
| 14. Delivery | GitHub Pages frontend, workstation server with SQLite migration, Docker recipe | Docker absent from build environment. No public API deployment |

The browser stores intervals as source seconds, with output length equal to source span divided by speed. Source-relative markers follow cuts. The same canvas is used for real-time browser recording and preview. Guides are omitted from recording. The optional local service handles a separate snapshot, normalizes source names to numbered slots, stores job state in SQLite and uses one subprocess at a time. It never executes text instructions as shell commands.

## API for a trusted single-user workstation

Run one instance at http://127.0.0.1:8765. No CORS or remote access. Every modification requires the X-Cutframe header set to 1. The browser queue sends files only to this local origin. The formatted schema is available at /openapi.json.

| Method and route | Contract |
| --- | --- |
| POST /api/jobs | Project JSON with media sizes in bytes, cuts and ratio. Returns id |
| PUT /api/jobs/{id}/{slot}?offset=N | Binary chunk up to 8 MiB. Returns next byte offset. Mismatch returns 409 |
| GET /api/jobs/{id} | State and per-source byte offsets for resume |
| POST /api/jobs/{id}/submit | Check lengths and MP4 or WebM signatures, then queue. Also retries cancelled or failed jobs |
| GET /api/jobs | State, completed clip count, total and error for each job |
| POST /api/jobs/{id}/cancel | Stop queued or active job |
| GET /api/jobs/{id}/video | Download completed MP4 |
| DELETE /api/jobs/{id} | Remove inactive job and stored files |

Single-user only. No login, tenant separation, secure sandbox for untrusted codecs or automatic expiry. Do not expose it to the internet. Use trusted media and projects. Limit 50 retained jobs, 32 GiB per job and 3,000 clips. Allow disk space for originals plus intermediate files. Workstation retention ends when the user removes a job. Browser data is separate and may be evicted. On shared devices use the local server on an isolated account. Browser storage is origin-wide.

## Reproducible tests and benchmarks

- node test.cjs covers cuts, undo, caption timing, waveform analysis, gap removal, simulated three-hour ranking and keyword retrieval.
- python tests/queue_test.py uses two generated 320×180 sources, tone and silent audio. It checks malformed input, unauthorized origin, partial and resumed transfers, cancellation, retry, video decoding and deletion. Debian 13, Python 3.12, FFmpeg 7.1.6, CPU-only container. One 3-second 1280×720 job took 2.489 seconds from retry through polling. FFprobe showed 3.000 seconds on both streams. Decoded RGB samples were [254,0,0], [0,0,255] and [28,30,27].
- Open the editor with #check in a separate tab, press Start browser test and keep it visible. It records synthetic footage, imports it, edits it, tests on-device recovery and reopens the export. Initial Linux Chrome 156 cloud run reached test start at 1,403 ms. Split, move, caption and grade took 11.1 ms combined on two clips. The first unattended test stalled waiting for audio permission, so the test now requires a click. These are single runs on shared hardware. No multi-hour or sustained 60 fps claim.
- Optional models use quantized CPU/WASM workers and are loaded only when selected. Whisper Tiny trades accuracy for smaller downloads, Base is larger. MiniLM scores text similarity only. Check model terms before redistribution. No model weights, user content or API keys are packaged.

## Next milestones

Test with longer multilingual footage, instrument export drift, add proxy generation and independent track clocks, then evaluate multimodal retrieval on labelled intervals. Hosted collaboration requires authenticated access, storage policy and deployment review first.

## Follow-up acceptance results

The click-started Chrome 156 diagnostic ran twice on the deployed site. Both MP4 outputs reopened at 1280×720 and playback advanced. The 1.98 s timeline produced 3.57 s and the 1.59 s timeline produced 2.03 s. One exceeded the smoke test tolerance of 0.8 s. The second met that loose threshold, but both are unsuitable for frame-accurate timing. Browser exports now request a duration check and flag differences over the larger of 150 ms or 0.5%. For timing-sensitive work use the local FFmpeg queue with supported effects. A second run of the local integration test took 3.63 s for the same 3.00 s output, with both streams still exactly 3.00 s by FFprobe.

Live keyword search for “Beyond the ridge” found the 7–12 s interval. Appending it extended the sample from 38 to 43 s. Optional learned search remains unverified.
