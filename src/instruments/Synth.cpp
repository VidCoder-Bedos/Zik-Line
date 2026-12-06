#include "instruments/Synth.h"
#include "core/Types.h"
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#include <cmath>
namespace nova {
void Adsr::set(double a_,double d_,double s_,double r_,double sr_){a=a_;d=d_;s=s_;r=r_;sr=sr_;}
void Adsr::noteOn(){state=1;phase=0;}
void Adsr::noteOff(){state=3;phase=0;}
float Adsr::next(){
  double dt=1.0/sr; phase+=dt;
  if(state==1){ if(phase>=a){state=2;phase=0;} return (float)std::min(1.0,phase/std::max(a,1e-6)); }
  if(state==2){ if(phase>=d){state=4;phase=0;} return (float)(1.0-(1.0-s)*std::min(1.0,phase/std::max(d,1e-6))); }
  if(state==4) return (float)s;
  if(state==3){ float v=(float)std::max(0.0,1.0-phase/std::max(r,1e-6)); if(phase>=r) state=0; return v; }
  return 0;
}
void SynthVoice::renderNote(AudioBuffer& out,const MidiNote& note,double tps,int off){
  double freq=midiToFreq(note.pitch); int start=off+(int)(note.startTick/tps*out.sampleRate()); int len=(int)(note.lengthTicks/tps*out.sampleRate());
  env_.set(0.01,0.1,0.7,0.15,out.sampleRate()); env_.noteOn();
  double ph=0; for(int i=0;i<len && start+i<out.samples();++i){
    ph+=freq/out.sampleRate(); double cyc=ph-std::floor(ph); float v=0;
    if(wave_==Wave::Sine) v=std::sin(2*M_PI*ph);
    else if(wave_==Wave::Saw) v=(float)(2*cyc-1);
    else v=(cyc<0.5?1.f:-1.f)*0.6f;
    float e=env_.next(); float s=v*e*(note.velocity/127.f)*0.5f;
    for(int ch=0;ch<out.channels();++ch) out.at(ch,start+i)+=s;
  }
  env_.noteOff();
}
void renderMidi(AudioBuffer& out,const std::vector<MidiNote>& notes,Wave w,double tps){ SynthVoice v; v.setWave(w); for(auto& n:notes) v.renderNote(out,n,tps,0); }
} // namespace nova
