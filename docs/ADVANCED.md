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
