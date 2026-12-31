# CutFrame • advanced editing and delivery

## Export choices

| Route | Where footage goes | Practical limits |
| --- | --- | --- |
| Export → Frame-by-frame WebM | Browser memory | 0.1–120 s master. VP8 and optional Opus via WebCodecs. Current canvas size. Decodes up to six minutes of selected source audio. Speed changes affect pitch. |
| Export → Render video | Browser MediaRecorder | Real time. Timing can drift. Keep this tab in the foreground. Inspect duration before publishing. |
| Export → Cloud MP4 | Shared Render free service in Singapore | 256 MiB total, 8 files, 180 cuts, 480 s output, 1,000 caption lines. 720p master plus optional three Shorts. |
| Local queue | Your workstation | 32 GiB job limit. Up to 3,000 cuts. Optional dispatch to SSH workers. |

The cloud panel does not upload on open. **Send synthetic test only** generates a moving square and sends that sample. **Upload edit and render** sends the complete referenced original videos, including unused footage, caption data and cut settings. Avoid sensitive files. Browser-only graphics and music are excluded and block cloud submission. Each job uses a random bearer credential in tab session storage. Reopen Cloud MP4 in that tab after a refresh to check, download or delete. Resume needs the same source files and timeline. Jobs are temporary. The service checks every 30 seconds. Uploads and queued jobs expire after 30 minutes. Renders time out after 40 minutes. Finished files remain for about 30 minutes after completion. Idle suspension can delay cleanup and restarts can lose jobs. Delete manually after download. Render jobs have no account login or durable storage. Separate encrypted backups are described below. The free queue is shared, limited to six pending or retained jobs and 20 starts per hour. A shared 512 MiB reservation limit applies to source uploads. Pause transfers between chunks and preview finished files in the export panel. A cold start may require retrying.

## Browser intelligence

Open Vision & motion. Enter a subject and a shorter target duration. Match offline scores colour, brightness, detail and transcript terms across up to 96 windows. Download & match with CLIP runs a quantized model on up to 12 sampled images and combines visual scores with captions. Review the chosen time ranges and apply or cancel. Download & write a title runs SmolLM2 on the prompt and an excerpt of your timeline captions. Review generated wording for accuracy. Both optional models use browser workers and require third-party downloads from jsDelivr and Hugging Face. Budget several hundred MB of network traffic and more working memory. Close the panel to stop the worker. No model is downloaded by default.

## Local intelligence

Use the local installation in the README with Python 3.12. Environment variables are read when starting Python. No API key is needed. Use models you have permission to run. The Python server addresses loopback, so run it directly on the workstation alongside the models.

- **Voice grouping** runs during indexing on unlabelled timed captions. Supply SRT or enable CUTFRAME_ASR=1 and install faster-whisper. The indexer streams mono PCM and compares cepstral features of up to four seconds per caption. Groups are per file, can split or merge voices incorrectly and cannot separate overlapping speakers. They are anonymous sound clusters. Explicit labels take priority. Set CUTFRAME_VOICES=0 to disable. Inspect Footage index → Append Voice lines.
- **Vision & motion → Use Ollama** requires an already installed local Ollama vision model with structured JSON support on port 11434. Set CUTFRAME_VISION to its installed name. Up to 12 timeline windows contribute one still each plus short caption excerpts. The model orders windows, explains its choice and can request hook, normalization and Shorts operations. The server rejects duplicate, unknown or out-of-bounds window IDs. Review before applying. The regular Review edit button still uses the deterministic parser.
- **Use Stable Diffusion** requires an installed Stable Diffusion WebUI with its API enabled on local port 7860 and CUTFRAME_DIFFUSION=1. The prompt goes to that service. A PNG becomes a four-second push-in clip. **Create 4 s clip** instead draws original motion graphics from your headline and style entirely in the browser. Save the WebM or import it. Importing replaces the initial illustrated demo. In a real project, use Clip settings to select the new source as B-roll, then remove its standalone timeline block if desired.
- The repository tests use synthetic tones for clustering and mocked model responses for contract checks. They do not establish speaker accuracy or real model quality.

## Private worker pool

Run the coordinator directly on Linux or macOS with Python and SSH. Each trusted worker needs this same checkout in ~/cutframe, python3 and FFmpeg. Configure SSH aliases and verify host keys outside the app. Set CUTFRAME_SSH_WORKERS to comma-separated SSH config aliases before starting server.py. Run one alias per worker slot, up to eight. Local jobs continue to use CUTFRAME_WORKERS independently. Choose Send to private worker and confirm to send the entire uploaded media pool, including unused sources, to a configured machine. Ordinary jobs stay local. Transport uses SSH with strict host-key checks and batch authentication. No private keys belong in this repository. Each receiver uses a temporary folder and streams back the master and any Shorts. An interrupted transfer requires retrying the job. A cancelled remote process may continue until the SSH connection closes or encoding ends. Only use trusted hosts.

For a local transport test set CUTFRAME_SSH_WORKERS=loopback and run python tests/queue_test.py. This exercises a child receiver process without SSH. It is not a multi-host benchmark.

## Verification

Run node test.cjs, node tests/director.cjs, python tests/queue_test.py, python tests/cloud_test.py, python tests/voices_test.py and python tests/intelligence_test.py. Open [frame diagnostics](https://vishalydv3406-rgb.github.io/cutframe/#frames) for the WebCodecs round trip or [recording diagnostics](https://vishalydv3406-rgb.github.io/cutframe/#check) for MediaRecorder. Both use generated test media and temporary browser storage.

### Observed end-to-end results

On the public Pages site, Chrome generated an audio/video test source, imported and split it, restored the draft, applied and undid a plan, encoded a frame-by-frame WebM and reopened it for playback. The 1280×720 result measured 2.00 s against 2.00 s expected. A generated motion card imported at 4.00 s. The live Render job accepted a separate synthetic clip, finished, served a download and confirmed deletion. Run node tests/webm.cjs for an independent FFprobe check of the WebM writer with 60 VP8 frames over 2 seconds. These are short tests, not a long-form performance guarantee.

Run node tests/match.cjs and python tests/cloud_test.py --long for the highlight selection and eight-minute gateway tests. A 160×90 solid colour source at 2 fps yielded a 480.000 s MP4 using the local cloud API test client in 63.97 s. This is a synthetic regression check, not a hosted throughput benchmark.

### Voice review in the browser

Select a source with timed speech captions, then open Audio lab → Group voices. Review the anonymous groups, rename them or assign matching names to merge. Apply labels when ready. Restore previous labels reverses the last application during the same session. The browser worker uses 16 kHz audio and up to four seconds per caption. It skips very short or silent turns and leaves existing speaker prefixes untouched. Run node tests/voice-browser.cjs with FFmpeg's flite support to check eight sentences from two synthetic voices. This does not measure accuracy on natural speech or overlapping speakers.

The browser headline model uses the SmolLM2-135M-Instruct-ONNX repository. If loading or generation fails, the editor labels the suggested excerpt as a caption fallback. The model and fallback both require explicit application before changing your timeline.

## Portable recovery and independent render tasks

Open My projects → Portable backups. Save a full .cutframe archive in a local or synced folder. It contains **unencrypted** original videos including unused sections, captions and the current timeline. Session-only graphics and music, previous undo states, index caches and jobs are excluded. Restore from Open archive. A demo project needs the matching illustrated demo. For a smaller backup use Encrypted timeline only. This encrypts filenames, captions and cut decisions with AES-256-GCM and a key derived from a passphrase using PBKDF2-SHA256 with 600,000 iterations. Keep your passphrase separately and reload originals in order before opening the .cflock file. Test recovery before discarding originals. Browser persistence can reduce eviction risk but does not survive clearing site data.

Export → Split between devices creates three independent, editable 9:16 excerpt projects. Each includes **complete** referenced sources including overlays. Transfer each archive privately to a device you trust. Open the archive there and use Export. The original device can render the master independently. This is manual distribution. It requires no second hosted instance and does not pool compute for one master.

## Browser models and voice evaluation

Vision & motion → Download & plan uses CLIP to rank up to 12 samples, adds recognized command operations, then asks SmolLM2 for a headline when selected captions exist. Target length applies before speed or removal operations. Review every step including replacement of opening text. Draw scene from brief uses seeded canvas graphics. Choose city, forest or mountains and a palette such as sunset or night. Save a PNG or animate a four-second camera move.

In Audio lab choose ECAPA for optional browser voice grouping. The [repeatable check](https://vishalydv3406-rgb.github.io/cutframe/speaker-check.html) downloads the public pyannote sample and labels on demand. With supplied turn boundaries the basic browser algorithm matched 5/10 turns and ECAPA with two known speakers matched 9/10 in one run. The sample is small and includes overlap. This does not measure automatic speaker counting or end-to-end diarization. Review short turns manually.

## Optional container setup for both workstation models

Docker Compose with sufficient CPU memory and several GB of disk and network capacity is required. Review the [vision model](https://ollama.com/library/qwen2.5vl) and [image model license and limits](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5) before downloading. From the repository root run

```sh
docker compose -f docker-compose.yml -f docker-compose.ai.yml up --build
```

Wait for the vision pull to finish and the diffusion server to start. Open http://127.0.0.1:8765 and choose Vision & motion. Only the studio publishes a loopback port. The two model services use internal Compose networking. CPU inference can be slow and requests can time out. Stop with Ctrl+C. Named volumes retain downloaded weights. This optional configuration has routing and mocked response tests. A complete build and model inference on Docker remain unverified.

## Two-worker delivery

Export → Cloud MP4 → Parallel master + 3 Shorts starts independent jobs on cutframe-render-v3406 and cutframe-worker-v3406 in Singapore. The master worker gets the master timeline. The other worker renders a shorter sequence from the three highlight ranges and crops three 720 × 1280 MP4s. Complete referenced originals, captions and settings go to each relevant service. This can double upload traffic and consumes shared free hours. Both services are opt-in. Use the synthetic test to check both queues without sending project data. There is no guarantee of a speedup. FFmpeg rounds cuts to frame boundaries, so inspect excerpt edges.

Keep the same tab open. Both tokens are stored in session storage. Pause affects uploads only. Resume missing uploads requires identical source file metadata and the same timeline. Save the four outputs separately. Cancel and delete both removes both temporary jobs. An expired or failed job may require a fresh export.

## Optional encrypted cloud recovery

Projects → Portable backups → Cloud backup. Enter a unique passphrase of at least 12 characters. Save new backup encrypts one timeline in the browser using the same format as local .cflock files. Store the resulting recovery code and passphrase securely. The code authorizes download and deletion. The passphrase is needed for decryption. Neither is saved to the project or recoverable by the service. Use a separate code for each snapshot. Lost codes can leave unreachable encrypted records.

Only encrypted timeline data is uploaded for backup. Reload original files in their original order before restoring on another device, or start with the matching demo. Save an independent local copy. A 256 KiB size limit, 1,500 snapshot shared cap and 60 write attempts per hour per running instance apply. Snapshots are stored in Neon Postgres in Singapore with no scheduled expiration. They can still be lost if the service or database is removed. The render queues remain temporary.

For self-hosting, run docs/vault.sql against a dedicated Postgres database. Grant the app role SELECT, INSERT and DELETE on cutframe_backups. Set CUTFRAME_VAULT_URL only in the primary Render service secret environment and redeploy Dockerfile.cloud. No database variable is needed on the second service. Change the fixed origin and worker hosts for your deployment. Never commit connection strings.

## Evaluating speech

The voice check now reports both known and estimated speaker counts using the same embeddings. For your own short two-speaker conversation supply matching audio and a standard RTTM file. Each SPEAKER row uses columns 4 and 5 for the start and duration in seconds and column 8 for the reference identity. The scoring function maps at most one anonymous group to each speaker. Extra groups and skipped turns count against the score. The two-speaker reference requirement applies to this evaluation only.

## Long-term media copies

Choose Projects → Portable backups → Encrypted media. Encrypt Project writes a .cfmedia file containing the current .cutframe project and its full original videos. Optional session music and graphics are excluded. Protect an existing MP4/WebM with Encrypt video or use the encrypted save actions on finished cloud or browser outputs. Choose a local or synced folder you control. CutFrame cannot check sync status. Cloud jobs still expire, so save each output promptly.

A fresh random salt and passphrase derive a per-file AES-GCM key with PBKDF2-SHA256 (600,000 iterations). Each 4 MiB chunk authenticates the file header and uses its own counter IV. The header reveals type and size. Direct file writes use the browser save picker. Browsers without that picker have a 256 MiB fallback download limit. Some render pathways still buffer the rendered blob before encryption. Check free space for the archive and restored files. Decrypt to file produces a readable copy. Restore a decrypted .cutframe through Open archive. Protect your passphrase and verify a complete restore independently.

## Browser voice review and test results

After ECAPA analysis, changing the count between one and six reuses the computed group alternatives. It resets pending manual edits after confirmation. Open Correct individual lines to assign or remove a voice label on any cue. Apply and review before exporting.

[Run the benchmark](https://vishalydv3406-rgb.github.io/cutframe/speaker-check.html) → Test three additional public conversations. The browser downloads the audio from [AppTek Call-Center Dialogues](https://huggingface.co/datasets/apptek-com/apptek_callcenter_dialogues) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The project stores no public recordings or transcript text. These results use the first 24 labelled turns per test row in the diarization configuration with reference boundaries. They measure speaker grouping only.

| Row | Basic | ECAPA with two speakers | ECAPA automatic | Estimated groups |
|---|---:|---:|---:|---:|
| 0 | 20 | 21 | 21 | 3 |
| 1 | 16 | 23 | 19 | 4 |
| 2 | 19 | 22 | 21 | 4 |
| Total out of 72 | 55 | 66 | 61 | |

The sample is small. Automatic counting split voices on all three calls. Enter the known count when possible. Move the starting row to test other calls. Public dataset availability, order and model downloads may change.

## Optional image workflow

[Open the B-roll notebook](https://colab.research.google.com/github/vishalydv3406-rgb/cutframe/blob/main/CutFrame-Broll.ipynb) in a free runtime if available. Only enter non-sensitive prompts. The notebook fetches model weights to a hosted runtime. No source video is required. Save the PNG and use Vision & motion → Animate a PNG or JPEG to create a center-cropped four-second push-in. The notebook code was syntax checked. Hosted inference and free runtime availability are unverified.

On a running local AI workstation, Vision & motion → Test workstation models submits two colored rectangles to Ollama and requests a landscape PNG from the diffusion service. It reports each outcome separately. This diagnostic does not run on GitHub Pages. Use the CLIP and headline options for on-device planning.

## Magic Reels

Open Magic Reels in AI Studio. Choose Pulse for two-second selections on a four-beat grid, Cinema for four-second shots or Story for longer six-second takes. Set a maximum of 8, 15, 30, 45 or 60 seconds. Ranking samples up to 90 windows for visual changes, detail and available captions. Optional CLIP uses up to 36 sampled frames. All processing stays in the browser. For spoken footage run Audio lab or import SRT first. Highlighted words use approximate timing within each caption. Shot boundaries can cut across speech.

Build my Reel puts the strongest selection first. Tap a time or scrub through the portrait preview. Apply & play creates a 9:16 timeline. Undo restores the previous clips and aspect ratio. Lift is an original 120 BPM instrumental that loops every 16 seconds. Set volume to zero for silence from the preset or use Music + image to change the mix. An uploaded track takes precedence. Frame-by-frame WebM and real-time browser recordings include animated captions and music. Remove music before using cloud or workstation FFmpeg. Those exports use standard captions.

## Upload and auto-edit

One scene selects one continuous excerpt at original speed, up to 60 seconds from one source. Speech edits may trim a few seconds at sentence boundaries. The start slider changes the source range. Three Reels selects three disjoint windows, reducing their length if needed. Beat montage and Cinema mix explicitly opt into combining separate shots.

Choose music previews four original local loops from the bundled catalog. Changing a song keeps the current cut. Use Upload song for your own audio. No external music subscription or API key is needed.

Selection uses pauses, frame quality and audio activity where available. One scene automatically attempts on-device Whisper Tiny for eligible audio. The first run downloads model files. Select Skip transcription for a fast visual edit or turn AI speech analysis off in Edit preferences. Entering a topic also enables transcription. The editor scores likely question and answer pairs, favors complete sentences, and can stop up to six seconds early to preserve the ending. Captions use estimated word timing. A local clustering pass groups visually similar frames, and motion and detail guide a smooth crop. This can follow a moving background instead of the speaker. Use Keep full frame when needed. Music dips during speech and fades at the end in browser exports. Recognition can be inaccurate. Keywords match transcript words, without translation. Missing transcripts fall back to audiovisual scoring. Review the displayed source range and adjust as needed.

Edit preferences lets you preserve the full picture over a blurred background, mute camera audio, add an opening title, change the duration or silence the music. Download uses a real-time browser recording. Keep the tab visible. MP4 availability depends on the browser. For precise WebM timing use Edit timeline → Export → Frame-by-frame WebM. Browser-only framing and music are unsupported by the FFmpeg renderer.

In the studio choose Add your song, choose an unprotected local audio file, audition it and set the starting point and volume. Alternatively select one song alongside your videos in Upload & auto-edit. Audio is decoded in this tab. The file size limit for songs is 180 MiB and formats depend on browser codecs. Songs are session-only and must be reselected after reloading or restoring. Browser exports include them. The precise encoder loops the selected song from the chosen starting point, returning to the beginning of the song after the end.

Choose One highlight Reel, 3 separate Reels or Full video. The first two rank sampled frames and available captions and energy. Pulse estimates tempo on up to a minute of the custom audio and uses four beats per shot when the estimate is available. Timing is approximate. Three Reels ranks each third of the current timeline separately. Switch with Reel 1, 2 and 3, and export or save each version separately before leaving. Full video preserves the selected aspect ratio and applies grading, a faster intro, peak balancing, pause removal where detected and duplicate removal where captions exist. Automatic audio scanning is limited to 20 minutes and 200 MiB per video. A missing audio analysis does not prevent visual edits.

Use Import without editing to build a timeline manually. Uploading more videos appends to your current timeline before automatic ranking. Undo the montage to return to that source timeline. For a fresh edit start a new session. Music controls are independent of timeline undo.

### Spoken highlights

Auto keeps the original language. For mixed Hindi and English, try Hindi / Hinglish if automatic language detection misses Hindi. This selects the Whisper language hint. Recognition, language switches and estimated word timing can be inaccurate. A larger Base model is available in preferences. Retry speech retains the previous transcript on failure. Above 20 minutes or 200 MiB per file, import matching SRT or VTT subtitles.

After recognition, the editor ranks phrases using questions, emphasis, topic words and audio energy. Select a line to play it, star a line to emphasize its caption, or choose Start here for a continuous excerpt from that source. An arrow marks lines outside the current cut. Selecting those builds a new excerpt. Check edits before download. Highlight styling applies to browser Reel exports.
