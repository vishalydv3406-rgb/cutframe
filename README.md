# Cutframe

[Open Creator Studio](https://vishalydv3406-rgb.github.io/cutframe/)

A local-first rough-cut editor. Start with the animated sample, or import browser-compatible video. The first import replaces the demo. GitHub Pages serves static code. No footage, prompts, transcripts or renders are sent to a server.

## Try it

- Click the ruler to seek. Space plays, S splits. Drag a block to move it. Click the audio row to mute or the caption row to edit. Clip settings adjusts source limits, rate, volume and a linked B-roll overlay. The overlay replaces the picture while retaining primary audio.
- Try “Make the hook faster”, “Make a 20-second cut”, “Make an 8-minute YouTube video”, “Add B-roll”, “Mute” or “Remove repeated takes”. Use one instruction at a time. Undo and redo change clip decisions. Aspect ratio and source transcript changes are separate.
- Duration edits sample up to roughly 180 windows plus clip boundaries, then a Web Worker ranks visual changes, contrast, transcript density and vocabulary diversity. The selected intervals keep their original order. This heuristic can cut mid-sentence. Review before publishing. The prompt parser is rule-based.
- Import a source SRT for timed captions and transcript cuts. Removing pauses uses speech boundaries. Removing repeated takes also filters identical normalized lines. Clips without transcripts are retained.
- Save the project JSON before closing the tab. It includes filenames, subtitles and edit decisions. Treat it as private. Restore by importing the same files in the same order and opening Project → Restore timeline.
- Desktop Chrome recommended. Export records WebM in real time. Keep the tab visible. Three Shorts renders consecutive vertical excerpts capped at 60 seconds. Browser seeking can cause gaps and memory use increases with length. Use offline rendering for long edits.

## Offline AI and MP4

Install Python 3.10+ and FFmpeg with ffprobe, libx264 and drawtext on PATH. From the downloaded repository:

    python -m pip install faster-whisper
    python cutframe.py transcribe interview.mp4 --model small

First use downloads model weights. Local CPU inference produces interview.srt beside the video. Load that file for the selected source in the editor. For rendering only, no Python packages are needed. Place the saved timeline and all original videos with unique filenames in one directory.

    python cutframe.py render project.cut.json --normalize --output final.mp4

This serial job transcodes clips to temporary files, joins them and optionally normalizes integrated loudness. Allow temporary disk space proportional to output length. The illustrated demo is browser-only. Caption fonts and placement may differ. No hosted GPU queue, speaker diarization or generative footage synthesis.

## Development

Run python -m http.server 8000 and visit http://localhost:8000. No build step or API keys. The main branch root publishes to Pages. Keep personal media outside the repository.
