#pragma once
#include "audio/AudioBuffer.h"
#include "audio/AudioGraph.h"
namespace nova {
AudioBuffer renderOffline(const AudioGraph& graph, int channels, int samples, SampleRate sr);
} // namespace nova
