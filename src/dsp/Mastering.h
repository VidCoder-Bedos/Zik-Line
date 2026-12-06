#pragma once
#include "audio/AudioBuffer.h"
namespace nova {
// Mastering chain: gentle high-shelf + limiter + peak normalize. Deterministic, offline.
void masterChain(AudioBuffer& b, double sampleRate = 48000.0);
double estimateLufsApprox(const AudioBuffer& b); // RMS-based loudness estimate (not full K-weighting)
} // namespace nova
