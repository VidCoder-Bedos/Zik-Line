#include "audio/Mixer.h"
#include "instruments/Synth.h"
#include "dsp/Dsp.h"
#include <cmath>
namespace nova {
double ticksPerSecond(double bpm){ return bpm/60.0*480.0; }
AudioBuffer mixProject(const Project& p, int totalSamples){
  double tps=ticksPerSecond(p.bpm);
  int need=totalSamples;
  if(need<=0){ double maxTick=0; for(auto& t:p.tracks) for(auto& n:t.notes) maxTick=std::max(maxTick,n.startTick+n.lengthTicks); need=(int)(maxTick/tps*p.sampleRate)+48000; }
  AudioBuffer mix(2, need, p.sampleRate);
  for(auto& t: p.tracks){
    if(t.muted) continue;
    AudioBuffer trackBuf(2, need, p.sampleRate);
    renderMidi(trackBuf, t.notes, Wave::Saw, tps);
    applyGain(trackBuf, t.gain); applyPan(trackBuf, t.pan);
    mix.addFrom(trackBuf);
  }
  return mix;
}
} // namespace nova
