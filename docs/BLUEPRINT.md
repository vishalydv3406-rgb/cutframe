# CutFrame • implementation and measurements

See [advanced features](ADVANCED.md) for the newer cloud, private worker, model, voice and frame export options. The measurements below describe the earlier local baseline.
[Project slides](https://vishalydv3406-rgb.github.io/cutframe/projects.html) · [Review a sample plan](https://vishalydv3406-rgb.github.io/cutframe/#agent)

## Reproduce the demo

1. Open the sample plan. The 38-second illustration has no sound or timed speech. Check the skipped steps, uncheck a proposed step and select Recalculate. Apply, split a clip, then undo twice to recover the original.
2. For a full run, start the local server as described in the README. Import an interview first and an architecture video second. Imported videos initially appear in sequence. Remove the architecture clip from the sequence to reserve it as B-roll while retaining it in the media pool.
3. Select the interview. Load a timed SRT with a repeated take and optional speaker prefixes such as “Alex: Why did we start?”. Alternatively install faster-whisper and set CUTFRAME_ASR=1 before starting the server. This can download model weights. Whisper does not assign speaker identities.
4. Open Footage index → Local queue → Index sources. Files transfer in 4 MiB chunks. Resume interrupted transfers with the same files in order. Matching uses filenames, sizes and modification dates. Keep the local server running. Select Use index on completion. Inspect estimated scenes, append an individual shot or all labelled lines by one speaker.
5. Ask “Make this into an 8-minute YouTube video” on a longer sequence. Review the rough cut. Then try “Tighten the first 15 seconds, remove repeated takes, add architecture B-roll, normalize dialogue, tighten pauses and create 3 Shorts after final render.” Review individual changes and apply. A combined prompt performs transcript and gap edits before hook acceleration.
6. Refine the timeline. Save a named version or download JSON. Footage index → Save chapters exports text using edited timestamps, available shots and transcript cues. Export → Local queue → Queue current edit produces a master followed by three portrait MP4s when the Shorts step is enabled. Download results before removing the job. Re-render after any edits.

## Implementation boundaries

| Area | Current implementation |
| --- | --- |
| Decisions | A bounded phrase parser creates operations on copies of source ranges. One accepted plan is one undo step. Exact normalized caption repeats can include intentional refrains. Check them manually. |
| Analysis | FFmpeg samples at 2 fps for scene changes, measures audio peaks and gaps, and optionally transcribes. Browser ranking combines visual change, contrast and transcript features. Optional MiniLM searches transcript text. No general-purpose LLM, vision-language inference or acoustic diarization. |
| Style | Match pacing excludes the reference from selection and uses its median shot length as a sampling preference. Long sources may use wider windows. No reference assets are copied into the cut. |
| Layers | Linked picture, B-roll, audio and captions. Filename matching falls back to another available source. Music + image accepts a user-provided looping bed and corner graphic for the current browser session. These master layers are excluded from drafts and local FFmpeg. No generative footage service. |
| Delivery | Three nonoverlapping excerpts of up to 30 seconds, one per third. Starts favor questions, labelled moments and visually distinct shots. Vertical center cropping may miss off-center subjects. Browser recording requires a foreground tab and timing can drift. |
| Deployment | GitHub Pages runs the editor. The optional FastAPI service uses SQLite and local disk on one workstation. CUTFRAME_WORKERS controls 1–8 concurrent worker threads launching subprocesses. Keep it on loopback. No hosted object storage, shared queue, multi-host scaling or tenant isolation. |

## Measurements

These are synthetic regression runs on one machine. They do not predict throughput for camera originals.

| Test | Observed result |
| --- | --- |
| node tests/director.cjs | A 10,800 s timeline with synthetic shot metadata yielded 480 s. Six-step plan, preserved originals, silent-source guard and three highlight ranges passed. |
| Same Node test | 600 gain changes with a yield every 32 clips. A 1 ms interval ran 18 times during the batch. Browser layout and sustained frame rate are unmeasured. |
| python tests/metrics.py --long | 10,800 s at 160×90, 2 fps, alternating solid colors, silent audio and two supplied speaker labels. 21,600 sampled frames, 720 scenes, 171.5 ms queued, 40.81 s processing. No speech inference in this run. |
| Same queue run | 20 one-second renders with two workers. p95 wait 20.789 s, p95 processing 3.718 s. GET /api/metrics separates index and render statistics. |
| python tests/queue_test.py | Decoded base, B-roll and monochrome frames. FFprobe verified a 3 s 1280×720 H.264/AAC master and three 720×1280 portrait exports. |

Also run node test.cjs. The render and index tests require the README dependencies and FFmpeg. Keep real media outside the repository.

### Browser QA

The public editor changed a 38 s sample to 33 s and restored 38 s on undo. Chrome imported real recorded media and restored the project from IndexedDB. MediaRecorder timing varied under load. A 1.72 s sequence reopened at 1.37 s and a separate run yielded just one frame. Treat browser recording as preview output. The diagnostic now checks both relative and absolute duration and the editor flags timing errors and disables downloads below half length. Use local FFmpeg for final delivery. The 600-clip planner test yielded between batches but animation callbacks varied across runs, so smooth interaction at that scale is unverified.
