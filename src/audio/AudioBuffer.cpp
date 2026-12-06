#include "audio/AudioBuffer.h"
#include <cmath>
#include <algorithm>
namespace nova {
AudioBuffer::AudioBuffer(int ch, int s, SampleRate sr) : sampleRate_(sr) { resize(ch, s); }
void AudioBuffer::resize(int ch, int s, SampleRate sr) { data_.assign(ch, std::vector<float>(s, 0.f)); sampleRate_ = sr; }
void AudioBuffer::clear() { for (auto& c : data_) std::fill(c.begin(), c.end(), 0.f); }
double AudioBuffer::rms() const {
  double sum = 0; long n = 0;
  for (auto& c : data_) for (float v : c) { sum += v*v; ++n; }
  return n ? std::sqrt(sum/n) : 0;
}
float AudioBuffer::peak() const { float p = 0; for (auto& c : data_) for (float v : c) p = std::max(p, std::abs(v)); return p; }
void AudioBuffer::addFrom(const AudioBuffer& o, int off) {
  for (int ch = 0; ch < std::min(channels(), o.channels()); ++ch)
    for (int i = 0; i < o.samples() && off+i < samples(); ++i) data_[ch][off+i] += o.data_[ch][i];
}
} // namespace nova
