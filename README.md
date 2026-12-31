# CutFrame AI

[Upload and auto-edit](https://vishalydv3406-rgb.github.io/cutframe/) · Choose a video for a continuous excerpt up to 60 seconds with local scene clustering, automatic speech analysis, captions and music ducking. Preview four original music loops, change the start and search spoken keywords locally. Drag in your own song alongside it, or adjust the soundtrack after previewing. Open Edit preferences for three Reels or full video cleanup. [Workflow and limits](docs/ADVANCED.md#upload-and-auto-edit)

[Open Magic Reels](https://vishalydv3406-rgb.github.io/cutframe/#reels) · Build a vertical highlight, preview Lift and apply the edit to your timeline. Browser export preserves music and animated captions.
[Voice benchmark](https://vishalydv3406-rgb.github.io/cutframe/speaker-check.html) · [Portable backups and split exports](docs/ADVANCED.md#portable-recovery-and-independent-render-tasks) · [Optional Docker AI setup](docs/ADVANCED.md#optional-container-setup-for-both-workstation-models)

[Interactive project slides](https://vishalydv3406-rgb.github.io/cutframe/projects.html) · [Review a six-step plan](https://vishalydv3406-rgb.github.io/cutframe/#agent) · [Implementation, measurements and limitations](docs/BLUEPRINT.md)

[Open Creator Studio](https://vishalydv3406-rgb.github.io/cutframe/#studio)

A local-first rough-cut editor. Start with the animated sample, or import browser-compatible video. The first import replaces the demo. GitHub Pages serves static code. Footage stays in the browser by default. Cloud MP4 explicitly transfers the full referenced files and captions to a shared Render service in Singapore. Local model and SSH routes also require separate actions. See [advanced features, privacy and setup](docs/ADVANCED.md).

[Welcome and interactive demo](https://vishalydv3406-rgb.github.io/cutframe/#welcome) · [Architecture, API, benchmarks and limits](docs/RELEASE.md) · [Roadmap](docs/ROADMAP.md)

## Local render queue

Install Python 3.12 and FFmpeg with ffprobe, drawtext, libx264 and AAC support. Run from the downloaded repository.

    python -m venv .venv
    # Activate the environment in your shell
    python -m pip install -r requirements.txt
    python server.py

Alternatively run docker compose up --build. Open http://127.0.0.1:8765 then use Export → Local queue. Choose imported MP4 or WebM media. Keep the server running while the browser is closed. Use Remove to delete the stored copies and result. The database migration runs automatically. CUTFRAME_HOME defaults to ~/.cutframe. No keys required. This single-user backend must stay on loopback.

## Studio update

Use the mode switcher for AI Studio, Quick Editor or Professional. Ctrl/Cmd K opens commands and themes. M adds a marker. Looks & FX adjusts the selected clip. Magic Edit proposes a duration and pacing change. Find moments searches the current edit and can append a matching range. Optional semantic search downloads MiniLM on demand. Final Check flags potential issues based on available metadata.


1. Use **Projects → Save copy** to name a draft and start local autosave. Each copy is independent. Select Include original videos to store a local IndexedDB copy. Otherwise only metadata and captions persist. For metadata-only drafts after a refresh, import the same originals in order before choosing the draft. Use JSON for a portable backup. Clearing browser storage deletes local drafts.
2. **Audio lab** analyzes the selected media source. Choose Analyze waveform for local peaks and quiet gaps. Use Transcribe for optional multilingual Whisper Tiny or Base. A first run downloads Transformers.js from jsDelivr and model assets from Hugging Face. Audio is processed by a worker on your device. Browser decoding is limited here to 20 minutes and 350 MB per source and can fail for unsupported codecs or limited memory. For larger clips use the offline companion.
3. **Transcript** searches the edited sequence. Click any result to seek, or Cut to remove that interval from the timeline. SRT export uses edited times, including speed and trimming. Report measures coverage, word count, B-roll and short cuts.
4. Combine supported actions, e.g. “Make the hook faster and create a 15-second cut”. Inspect the proposed steps and duration, then apply or cancel. Applied plans can be undone in one step. “Normalize audio” uses measured peaks, separate from offline loudness normalization. “Remove silence” uses quiet intervals on analyzed sources. Speech detection can make mistakes, so check the result.
5. Drag the scrubber, use I / O to trim, arrows to step 1/30 s, Shift + arrows for seconds, Ctrl/Cmd + Z for undo and Shift + Ctrl/Cmd + Z for redo. Use Ctrl/Cmd + S to open Projects.
6. Export at 720p or 1080p in WebM or MP4 when supported. The offline renderer still targets 720p. Run node test.cjs for regression checks.

## Try it

- Click the ruler to seek. Space plays, S splits. Drag a block to move it. Click the audio row to mute or the caption row to edit. Clip settings adjusts source limits, rate, volume and a linked B-roll overlay. The overlay replaces the picture while retaining primary audio.
- Try “Make the hook faster”, “Make a 20-second cut”, “Make an 8-minute YouTube video”, “Add B-roll”, “Mute” or “Remove repeated takes”. Undo and redo change clip decisions. Aspect ratio and source transcript changes are separate.
- Duration edits sample up to roughly 180 windows plus clip boundaries, then a Web Worker ranks visual changes, contrast, transcript density and vocabulary diversity. The selected intervals keep their original order. This heuristic can cut mid-sentence. Review before publishing. The prompt parser is rule-based.
- Import a source SRT for timed captions and transcript cuts. Removing pauses uses speech boundaries. Removing repeated takes also filters identical normalized lines. Clips without transcripts are retained.
- Save the project JSON before closing the tab. It includes filenames, subtitles and edit decisions. Treat it as private. Restore by importing the same files in the same order and opening Project → Restore timeline.
- Desktop Chrome recommended. Export records in real time. Keep the tab visible. Three Shorts renders consecutive vertical excerpts capped at 60 seconds. Browser seeking can cause gaps and memory use increases with length. Use offline rendering for long edits.

## Offline AI and MP4

Install Python 3.10+ and FFmpeg with ffprobe, libx264 and drawtext on PATH. From the downloaded repository:

    python -m pip install faster-whisper
    python cutframe.py transcribe interview.mp4 --model small

First use downloads model weights. Local CPU inference produces interview.srt beside the video. Load that file for the selected source in the editor. For rendering only, no Python packages are needed. Place the saved timeline and all original videos with unique filenames in one directory.

    python cutframe.py render project.cut.json --normalize --output final.mp4

This serial job transcodes clips to temporary files, joins them and optionally normalizes integrated loudness. Allow temporary disk space proportional to output length. The illustrated demo is browser-only. Caption fonts and placement may differ. Voice grouping and optional local vision and diffusion require the workstation. See the advanced guide.

## Development

Run python -m http.server 8000 and visit http://localhost:8000. No build step or API keys. The main branch root publishes to Pages. Keep personal media outside the repository.
