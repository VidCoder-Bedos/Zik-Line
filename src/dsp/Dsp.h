#pragma once
#include "audio/AudioBuffer.h"
#include <vector>
namespace nova {
class Biquad {
public:
  enum class Type { LowPass, HighPass, Peaking, LowShelf, HighShelf };
  void set(Type t, double freq, double sr, double q = 0.7071, double gainDb = 0);
  float process(float x);
  void processBlock(float* data, int n);
private:
  double b0=1,b1=0,b2=0,a1=0,a2=0,x1=0,x2=0,y1=0,y2=0;
};
class Compressor {
public:
  void set(double thresholdDb=-18, double ratio=4, double attackMs=10, double releaseMs=100, double sr=48000);
  float process(float x);
private:
  double thr=0.125, ratio=4, attack=0.001, release=0.01, env=0;
};
class Limiter {
public:
  void set(double ceilingDb=-1.0, double sr=48000);
  float process(float x);
private:
  double ceiling=0.89, env=0, release=0.0005;
};
class DelayEffect {
public:
  void set(double timeSec, double feedback, double mix, double sr);
  void processBlock(float* data, int n);
private:
  std::vector<float> buf_; size_t pos=0; double fb=0.35, mix=0.3;
};
class SimpleReverb {
public:
  void set(double mix, double sr);
  void processBlock(float* data, int n);
private:
  std::vector<float> buf_; size_t pos=0; double mix=0.3;
};
void applyGain(AudioBuffer& b, float gain);
void applyPan(AudioBuffer& b, float pan); // -1..1
} // namespace nova
