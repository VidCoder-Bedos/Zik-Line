# TEST REPORTS
## 2026-12-06 — Phase 1 foundations (Linux, g++ 12, CMake 4.5)
Result: 29/29 PASS. Smoke: render-demo → 4s stereo WAV RMS≈0.12; new-project → valid JSON.

## 2026-12-06 — Phase 2 (MIDI/automation/mixer/editor/presets)
Command: `cmake --build build -j && ./build/nova_tests && ctest --test-dir build`
Result: **44/44 PASS, ctest 100%**. New coverage: SMF MIDI roundtrip (3 notes, BPM/TPQ),
automation interpolation/clamps, normalize/trim/reverse, mixer audible vs muted-silent,
punch-in record, preset roundtrip.
Smoke: `nova export-midi demo.mid` (6 notes, 84 B), `nova mixdown mix.wav` (RMS≈0.15).
Known limits: MIDI reader handles note/tempo events; other SMF events skipped. Mixer uses saw synth per track (per-track instrument choice = Phase 3).
