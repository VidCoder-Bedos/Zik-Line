#include "composer/DrumSequencer.h"
namespace nova {
std::vector<MidiNote> drumPatternToNotes(const std::vector<DrumHit>& hits,int stepsPerBar,double tps){
  (void)stepsPerBar; std::vector<MidiNote> out; int pitchMap[]={36,38,42,39};
  for(auto& h:hits) out.push_back({pitchMap[h.drum%4], h.step*tps, tps*0.5, h.velocity});
  return out;
}
std::vector<DrumHit> defaultFourOnFloor(){
  std::vector<DrumHit> h;
  for(int s=0;s<16;++s){ if(s%4==0) h.push_back({0,s,110}); if(s==4||s==12) h.push_back({1,s,100}); if(s%2==0) h.push_back({2,s,70}); }
  return h;
}
} // namespace nova
