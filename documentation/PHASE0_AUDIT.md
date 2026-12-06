# PHASE 0 — Audit & Architecture (2026-12-06)

## Environment verified
- g++ 12.2 (C++20 OK), Python 3.11, Node 22, git.
- CMake absent initially; installed via pip (`cmake 4.5.1`) — documented, not vendored.
- JUCE not present; no license accepted yet → core built JUCE-free with an `AudioDevice` abstraction.
- Repo was empty (single README) → greenfield architecture.

## Decisions
- C++20, CMake, zero external deps for core (WAV/JSON hand-written) → reproducible builds, no license risk.
- Real-time rules enforced by design: preallocated buffers, SPSC lock-free command queue, no I/O/alloc on audio path.
- JUCE, ONNX, cloud backends = explicit opt-in integration points (see DEPENDENCIES_AND_LICENSES.md).
- Honest scope: no faked features; stubs state "not configured" instead of pretending.

## Risks
- Windows WASAPI/ASIO + JUCE GUI not yet validated (needs Windows + license).
- AI tempo/pitch analysis is heuristic DSP, not ML — documented as such.
- Project JSON is v1 minimal; MIDI file import/export planned.
