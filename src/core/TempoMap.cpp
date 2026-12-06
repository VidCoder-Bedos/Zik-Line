#include "core/TempoMap.h"
#include <algorithm>
namespace nova {
static constexpr double kPpq = 480.0; // ticks per quarter note (MIDI standard)
void TempoMap::addPoint(double tick, double bpm) {
  points_.push_back({tick, bpm});
  std::sort(points_.begin(), points_.end(), [](auto& a, auto& b){ return a.tick < b.tick; });
}
double TempoMap::bpmAtTick(double tick) const {
  if (points_.empty()) return 120.0;
  double bpm = points_[0].bpm;
  for (auto& p : points_) { if (p.tick <= tick) bpm = p.bpm; else break; }
  return bpm;
}
double TempoMap::ticksToSeconds(double tick) const {
  if (points_.empty()) return tick / kPpq * 60.0 / 120.0;
  double sec = 0;
  for (size_t i = 0; i < points_.size(); ++i) {
    double segStart = points_[i].tick;
    double segEnd = (i + 1 < points_.size()) ? points_[i+1].tick : tick;
    if (tick <= segStart) break;
    double upto = std::min(tick, segEnd);
    sec += (upto - segStart) / kPpq * 60.0 / points_[i].bpm;
    if (tick <= segEnd) break;
  }
  return sec;
}
double TempoMap::secondsToTicks(double seconds) const {
  double lo = 0, hi = seconds * 4 * kPpq + 1000;
  for (int i = 0; i < 60; ++i) { double mid = (lo+hi)/2; if (ticksToSeconds(mid) < seconds) lo = mid; else hi = mid; }
  return (lo+hi)/2;
}
} // namespace nova
