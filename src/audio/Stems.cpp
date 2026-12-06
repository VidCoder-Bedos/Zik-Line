#include "audio/Stems.h"
#include "audio/Mixer.h"
#include "instruments/Synth.h"
#include "dsp/Dsp.h"
namespace nova {
std::vector<AudioBuffer> renderStems(const Project& p){
  double tps=ticksPerSecond(p.bpm); double maxTick=0;
  for(auto& t:p.tracks) for(auto& n:t.notes) maxTick=std::max(maxTick,n.startTick+n.lengthTicks);
  int need=(int)(maxTick/tps*p.sampleRate)+48000;
  std::vector<AudioBuffer> stems;
  for(auto& t: p.tracks){
    AudioBuffer buf(2, need, p.sampleRate);
    if(!t.muted){ Wave w=t.instrumentWave==0?Wave::Sine:(t.instrumentWave==2?Wave::Square:Wave::Saw); renderMidi(buf,t.notes,w,tps); applyGain(buf,t.gain); applyPan(buf,t.pan); }
    stems.push_back(buf);
  }
  return stems;
}
} // namespace nova
