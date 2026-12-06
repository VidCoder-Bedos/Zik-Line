#pragma once
#include <atomic>
namespace nova {
// Real-time safe parameter: atomic target + linear smoothing in process block.
// No allocation, no locks on audio thread.
class Parameter {
public:
  Parameter(float v = 0.f, float min = -1.f, float max = 1.f) : value_(v), target_(v), min_(min), max_(max) {}
  void setTarget(float v) { target_.store(clamp(v)); }
  void setValueImmediate(float v) { float c = clamp(v); value_ = c; target_.store(c); }
  float get() const { return value_; }
  float getTarget() const { return target_.load(); }
  // Call once per block; coeff in (0,1], 1 = immediate.
  float next(float coeff = 0.1f) { float t = target_.load(); value_ += (t - value_) * coeff; return value_; }
private:
  float clamp(float v) const { return v < min_ ? min_ : (v > max_ ? max_ : v); }
  float value_; std::atomic<float> target_; float min_, max_;
};
} // namespace nova
