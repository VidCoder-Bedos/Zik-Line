#pragma once
#include "audio/AudioBuffer.h"
namespace nova {
void trimBuffer(AudioBuffer& b, int startSample, int endSample); // [start,end)
void applyFade(AudioBuffer& b, int fadeSamples, bool fadeIn);
void normalizeBuffer(AudioBuffer& b, float targetPeak = 0.99f);
void reverseBuffer(AudioBuffer& b);
} // namespace nova
