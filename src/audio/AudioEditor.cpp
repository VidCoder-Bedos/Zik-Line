#include "audio/AudioEditor.h"
#include <algorithm>
namespace nova {
void trimBuffer(AudioBuffer& b,int s,int e){
  s=std::max(0,s); e=std::min(b.samples(),e); if(e<=s){ b.resize(b.channels(),0,b.sampleRate()); return; }
  AudioBuffer out(b.channels(), e-s, b.sampleRate());
  for(int c=0;c<b.channels();++c) for(int i=0;i<e-s;++i) out.at(c,i)=b.at(c,s+i);
  b=out;
}
void applyFade(AudioBuffer& b,int n,bool fadeIn){
  n=std::min(n,b.samples()); if(n<=0) return;
  for(int c=0;c<b.channels();++c) for(int i=0;i<n;++i){ float g=(float)i/n; b.at(c,fadeIn?i:b.samples()-1-i)*=fadeIn?g:(1-g); }
}
void normalizeBuffer(AudioBuffer& b,float target){
  float p=b.peak(); if(p<1e-9) return; float g=target/p;
  for(int c=0;c<b.channels();++c) for(int i=0;i<b.samples();++i) b.at(c,i)*=g;
}
void reverseBuffer(AudioBuffer& b){
  for(int c=0;c<b.channels();++c) for(int i=0;i<b.samples()/2;++i) std::swap(b.at(c,i),b.at(c,b.samples()-1-i));
}
} // namespace nova
