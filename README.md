# NOVA Studio Ultimate

Next-generation DAW — C++20 audio engine, DSP, composer, instruments, AI orchestration.
**CREATE WITHOUT LIMITS.**

## Build (Linux/macOS/Windows)
```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
./build/nova_tests
./build/nova render-demo demo.wav
./build/nova new-project demo.nova.json
```
Requires CMake ≥3.24 and a C++20 compiler. No third-party dependencies in the core build.

## Status
Phase 0 (audit/architecture) + Phase 1 foundations: audio engine, DSP, synth, MIDI/harmony,
project save/load, WAV I/O, offline render, AI analysis + controlled orchestration — all tested.
JUCE/WASAPI/ASIO, GUI, cloud licensing and ML models are documented integration points, not yet implemented.
See `documentation/` for specification, architecture, roadmap, licenses and test reports.
