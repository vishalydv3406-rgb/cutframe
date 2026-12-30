# CutFrame AI • release checklist

## Audit at 3c9a8de
- [x] Existing demo, split/trim, clip order, reversible prompt plans, transcript cuts, aspect ratios, real-time browser recording and offline FFmpeg. Baseline Node tests passed.
- [ ] Partial. Video and audio are linked. B-roll substitutes the picture on a per-clip clock. No independent audio bus tracks or multicam. Whisper is optional and depends on external model files. Highlight ranking samples sparse frames. No multimodal reasoning.
- [ ] Correctness. Restoring a draft requires reimport. WebM recordings without duration metadata fail import. A silence threshold can accidentally trigger a target duration edit. The renderer can race seeks around cuts. Browser and offline caption layout differ.
- [ ] Performance. Duration recomputed inside every timeline block, full track DOM rebuilt during playback, full audio decode in RAM, no proxies. Inline scripts share globals.
- [ ] Privacy. Local browser storage is readable by other scripts on this origin. Source files must only be persisted by explicit choice. The CLI trusts project metadata and should run only on trusted local files. No cloud tenant boundary.
- [ ] UX. Single dense workspace, no visual inspector, no search palette, no version browser.

## Release gates
1. Audit and design tokens
2. Workspace modes and media
3. Timeline and review decisions
4. Real video round trip
5. Visual and audio effects
6. Local persistence and recovery
7. Transcript processing
8. Timestamp retrieval
9. Validated instructions
10. Short edits
11. Visual analysis
12. History and collaboration
13. Performance and tests
14. Release and documentation

Keep work on the existing static editor. Add optional local services. Never send private media to a public endpoint by default. Cloud multi-tenancy, learned visual retrieval and professional parity require separate acceptance tests.

## Current checkpoint

- [x] Browser project media recovery and version snapshots
- [x] Three editing layouts, palette and interactive welcome screen
- [x] Clip filters, picture in picture, markers and basic quality checks
- [x] Local queue with real encoding, upload resume, cancel and retry
- [x] Keyword retrieval and timestamp actions
- [ ] Validate optional inference downloads and multi-hour inputs
- [ ] Independent track clocks, visual-language retrieval and collaboration

See RELEASE.md for verification evidence and constraints per phase.
