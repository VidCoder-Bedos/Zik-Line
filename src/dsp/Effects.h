#pragma once
#include "dsp/Dsp.h"
namespace nova {
struct EffectChain { Biquad eq; Compressor comp; Limiter limiter; bool eqOn=true, compOn=true, limOn=true;
  void process(AudioBuffer& b){ for(int c=0;c<b.channels();++c){ float* d=b.channel(c); int n=b.samples(); if(eqOn) eq.processBlock(d,n); for(int i=0;i<n;++i){ if(compOn) d[i]=comp.process(d[i]); if(limOn) d[i]=limiter.process(d[i]); } } } };
} // namespace nova
