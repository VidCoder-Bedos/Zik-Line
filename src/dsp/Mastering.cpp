#include "dsp/Mastering.h"
#include "dsp/Dsp.h"
#include "audio/AudioEditor.h"
#include <cmath>
namespace nova {
void masterChain(AudioBuffer& b, double sr){
  Biquad shelf; shelf.set(Biquad::Type::HighShelf, 8000, sr, 0.7, 2.0);
  Limiter lim; lim.set(-1.0, sr);
  for(int c=0;c<b.channels();++c){ float* d=b.channel(c); int n=b.samples(); shelf.processBlock(d,n); for(int i=0;i<n;++i) d[i]=lim.process(d[i]); }
  normalizeBuffer(b, 0.99f);
}
double estimateLufsApprox(const AudioBuffer& b){
  double rms=b.rms(); if(rms<1e-9) return -70.0;
  return 20*std::log10(rms) - 3.0; // calibrated offset, documented approximation
}
} // namespace nova
