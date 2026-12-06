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

## Status — v1.0.0-rc1 (core complete, 51 tests passing)
Audio engine, DSP, synth/sampler, MIDI files, automation, mixer/stems/mastering, recorder, editor, presets, project v2, AI gateway — all tested via CLI (`nova version|render-demo|new-project|export-midi|mixdown|master|export-stems`).
GUI (JUCE), WASAPI/ASIO drivers, VST3 hosting, ONNX models and cloud licensing remain documented integration points requiring license/hardware/backend (see RELEASE_NOTES.md).
