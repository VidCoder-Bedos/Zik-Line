#pragma once
#include "audio/AudioBuffer.h"
#include <string>
namespace nova {
struct AnalysisResult { double rms=0, peak=0, spectralCentroid=0; int dominantPitchClass=0; double estimatedBpm=0; };
AnalysisResult analyze(const AudioBuffer& buf); // real DSP analysis, no ML model required
} // namespace nova
