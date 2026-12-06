#pragma once
#include <vector>
#include <cstddef>
namespace nova {
struct AutomationPoint { double timeSec = 0; float value = 0; };
class AutomationLane {
public:
  void addPoint(double timeSec, float value);
  void clear(){ points_.clear(); }
  float valueAt(double timeSec) const; // linear interpolation, clamped ends
  size_t size() const { return points_.size(); }
private:
  std::vector<AutomationPoint> points_;
};
} // namespace nova
