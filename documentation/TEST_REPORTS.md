# TEST REPORTS
## 2026-12-06 — Phase 1 foundations (Linux, g++ 12, CMake 4.5)
Command: `cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j && ./build/nova_tests`
Result: **29/29 PASS** (signal RMS/peak, biquad LP, limiter ceiling, compressor, synth audibility/clipping,
C-major triad, scale membership, drums, tempo roundtrip, project save/load, WAV roundtrip, graph+bypass,
null-device latency, SPSC FIFO, undo/redo, analysis pitch-class, AI approval gate, effect-chain stability).
Smoke: `./build/nova render-demo demo.wav` → 4s stereo WAV, RMS≈0.12, peak≈0.45; `new-project` → valid JSON.
Known limits: tempo estimator is a coarse heuristic; reverb is a simple delay-based design; no device-driver tests yet.
