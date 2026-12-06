#pragma once
#include "core/Types.h"
#include <vector>
namespace nova {
class AudioBuffer {
public:
  AudioBuffer() = default;
  AudioBuffer(int channels, int samples, SampleRate sr = kDefaultSampleRate);
  void resize(int channels, int samples, SampleRate sr = kDefaultSampleRate);
  void clear();
  int channels() const { return static_cast<int>(data_.size()); }
  int samples() const { return channels() ? static_cast<int>(data_[0].size()) : 0; }
  SampleRate sampleRate() const { return sampleRate_; }
  float* channel(int ch) { return data_[ch].data(); }
  const float* channel(int ch) const { return data_[ch].data(); }
  float& at(int ch, int i) { return data_[ch][i]; }
  float at(int ch, int i) const { return data_[ch][i]; }
  double rms() const;
  float peak() const;
  void addFrom(const AudioBuffer& other, int destOffset = 0);
private:
  std::vector<std::vector<float>> data_; SampleRate sampleRate_ = kDefaultSampleRate;
};
} // namespace nova
