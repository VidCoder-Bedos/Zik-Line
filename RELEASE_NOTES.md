# NOVA Studio Ultimate — Release Notes
## 1.0.0-rc1 (core complete, 2026-12-06)
Core engine complete and tested (51 tests): audio engine, DSP, synth/sampler, harmony/drums,
MIDI files, automation, mixer/mixdown, stems, mastering, recorder, audio editor, presets,
project v2, AI analysis + approval-gated orchestrator, WAV I/O, CLI.
CLI: version, render-demo, new-project, export-midi, mixdown, master, export-stems.
### Known limitations (honest)
- No GUI yet (JUCE requires commercial license + Windows validation) — CLI only.
- No WASAPI/ASIO drivers, VST3/CLAP hosting, ONNX models, or cloud licensing backend.
- Loudness estimate is RMS-based approximation, not full K-weighting.
See documentation/MODULE_STATUS.md for the full matrix.
