#pragma once
#include "audio/AudioBuffer.h"
namespace nova {
class Sampler {
public:
  void load(const AudioBuffer& sample){ sample_=sample; }
  void render(AudioBuffer& out, int destOffset, double pitchShiftSemitones = 0) const;
  bool loaded() const { return sample_.samples()>0; }
private:
  AudioBuffer sample_;
};
} // namespace nova
