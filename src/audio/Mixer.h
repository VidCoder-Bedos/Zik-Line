#pragma once
#include "core/Project.h"
#include "audio/AudioBuffer.h"
namespace nova {
// Offline mixdown: renders each track's MIDI via synth, applies gain/pan/mute, sums.
// This is the same code path used for export; real-time playback reuses the graph.
AudioBuffer mixProject(const Project& project, int totalSamples = 0);
double ticksPerSecond(double bpm); // PPQ=480
} // namespace nova
