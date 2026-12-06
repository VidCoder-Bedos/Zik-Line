# DEPENDENCIES AND LICENSES
Core build: **zero third-party dependencies** (C++20 stdlib only) — no license obligations.
Build tool: CMake ≥3.24 (BSD-3, system/pip-provided, not vendored).
Planned (NOT integrated — requires legal review before use):
- JUCE (commercial terms; GUI + WASAPI/ASIO). Integration: `src/platform/JuceAudioDevice.h`, CMake `NOVA_USE_JUCE=OFF` default.
- ONNX Runtime (MIT) for local AI models. `NOVA_USE_ONNX=OFF` default.
- ASIO SDK (Steinberg, restricted) — verify before shipping; WASAPI preferred.
- VST3/CLAP SDKs, FastAPI/PostgreSQL (cloud) — Phase 5/6 with license audit.
Rule: verify license/maintenance/compat before any integration; never vendor proprietary assets.
