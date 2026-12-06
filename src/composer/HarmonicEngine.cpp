#include "composer/HarmonicEngine.h"
#include <algorithm>
namespace nova {
std::vector<int> scaleIntervals(Scale s){
  switch(s){
    case Scale::Major: return {0,2,4,5,7,9,11};
    case Scale::Minor: return {0,2,3,5,7,8,10};
    case Scale::Dorian: return {0,2,3,5,7,9,10};
    case Scale::Mixolydian: return {0,2,4,5,7,9,10};
    case Scale::PentatonicMajor: return {0,2,4,7,9};
    case Scale::PentatonicMinor: return {0,3,5,7,10};
  } return {0,2,4,5,7,9,11};
}
std::string scaleName(Scale s){ switch(s){case Scale::Major:return "Major";case Scale::Minor:return "Minor";case Scale::Dorian:return "Dorian";case Scale::Mixolydian:return "Mixolydian";case Scale::PentatonicMajor:return "PentMajor";case Scale::PentatonicMinor:return "PentMinor";} return "?"; }
bool inScale(int n,int root,Scale s){ auto iv=scaleIntervals(s); int pc=((n-root)%12+12)%12; return std::find(iv.begin(),iv.end(),pc)!=iv.end(); }
std::vector<int> chordTones(int root,Scale s,int degree){
  auto iv=scaleIntervals(s); int n=iv.size(); std::vector<int> out;
  for(int k=0;k<3;++k){ int step=degree+2*k; int idx=step%n; int oct=step/n; out.push_back(root+iv[idx]+12*oct); }
  return out;
}
std::vector<MidiNote> generateProgression(int root,Scale s,double bpm,int bars){
  (void)bpm; std::vector<MidiNote> notes; double ticksPerBar=1920;
  int degs[]={0,3,4,0}; // I–IV–V–I in scale degrees (works for major/minor)
  for(int b=0;b<bars;++b){ auto ch=chordTones(root,s,degs[b%4]); for(int p:ch) notes.push_back({p, b*ticksPerBar, ticksPerBar*0.9, 90}); }
  return notes;
}
} // namespace nova
