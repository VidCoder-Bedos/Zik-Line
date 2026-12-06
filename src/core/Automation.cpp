#include "core/Automation.h"
#include <algorithm>
namespace nova {
void AutomationLane::addPoint(double t, float v){
  points_.push_back({t,v});
  std::sort(points_.begin(), points_.end(), [](auto& a, auto& b){return a.timeSec<b.timeSec;});
}
float AutomationLane::valueAt(double t) const {
  if(points_.empty()) return 0.f;
  if(t<=points_.front().timeSec) return points_.front().value;
  if(t>=points_.back().timeSec) return points_.back().value;
  for(size_t i=1;i<points_.size();++i){
    if(t<=points_[i].timeSec){ auto& a=points_[i-1]; auto& b=points_[i]; double f=(t-a.timeSec)/std::max(1e-9,b.timeSec-a.timeSec); return a.value+(b.value-a.value)*(float)f; }
  }
  return points_.back().value;
}
} // namespace nova
