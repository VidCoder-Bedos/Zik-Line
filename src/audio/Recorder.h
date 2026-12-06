#pragma once
#include "audio/AudioBuffer.h"
namespace nova {
// Punch-in recording: copies input into a track buffer over [start,end), leaves rest untouched.
// Real-time input comes from AudioDevice; this is the offline/testable core.
void punchInRecord(AudioBuffer& track, const AudioBuffer& input, int startSample);
} // namespace nova
