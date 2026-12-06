#pragma once
#include <vector>
namespace nova {
struct TempoPoint { double tick = 0; double bpm = 120.0; }; // tick: quarter-note units
class TempoMap {
public:
  void addPoint(double tick, double bpm);
  double bpmAtTick(double tick) const;
  double ticksToSeconds(double tick) const;
  double secondsToTicks(double seconds) const;
  const std::vector<TempoPoint>& points() const { return points_; }
private:
  std::vector<TempoPoint> points_;
};
} // namespace nova
