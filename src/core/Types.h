#pragma once
#include <cstdint>
#include <cmath>
#include <string>
namespace nova {
using Sample = float;
using SampleRate = double;
constexpr SampleRate kDefaultSampleRate = 48000.0;
struct AudioFormat { SampleRate sampleRate = kDefaultSampleRate; int channels = 2; int blockSize = 512; };
inline double midiToFreq(int midiNote) { return 440.0 * std::pow(2.0, (midiNote - 69) / 12.0); }
inline int freqToMidi(double freq) { return static_cast<int>(69 + 12 * std::log2(freq / 440.0)); }
} // namespace nova
