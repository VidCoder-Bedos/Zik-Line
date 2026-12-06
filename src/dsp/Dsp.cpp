#include "dsp/Dsp.h"
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#include <cmath>
#include <algorithm>
namespace nova {
void Biquad::set(Type t, double freq, double sr, double q, double gainDb) {
  double w = 2*M_PI*freq/sr, cw = std::cos(w), sw = std::sin(w);
  double alpha = sw/(2*q), A = std::pow(10.0, gainDb/40.0);
  double b0n=1,b1n=0,b2n=0,a0n=1,a1n=0,a2n=0;
  switch(t){
    case Type::LowPass: b0n=(1-cw)/2; b1n=1-cw; b2n=(1-cw)/2; a0n=1+alpha; a1n=-2*cw; a2n=1-alpha; break;
    case Type::HighPass: b0n=(1+cw)/2; b1n=-(1+cw); b2n=(1+cw)/2; a0n=1+alpha; a1n=-2*cw; a2n=1-alpha; break;
    case Type::Peaking: b0n=1+alpha*A; b1n=-2*cw; b2n=1-alpha*A; a0n=1+alpha/A; a1n=-2*cw; a2n=1-alpha/A; break;
    case Type::LowShelf: { double s=2*std::sqrt(A)*alpha; b0n=A*((A+1)+(A-1)*cw+s); b1n=-2*A*((A-1)+(A+1)*cw); b2n=A*((A+1)+(A-1)*cw-s); a0n=(A+1)-(A-1)*cw+s; a1n=2*((A-1)-(A+1)*cw); a2n=(A+1)-(A-1)*cw-s; break; }
    case Type::HighShelf: { double s=2*std::sqrt(A)*alpha; b0n=A*((A+1)-(A-1)*cw+s); b1n=2*A*((A-1)-(A+1)*cw); b2n=A*((A+1)-(A-1)*cw-s); a0n=(A+1)+(A-1)*cw+s; a1n=-2*((A-1)+(A+1)*cw); a2n=(A+1)+(A-1)*cw-s; break; }
  }
  b0=b0n/a0n; b1=b1n/a0n; b2=b2n/a0n; a1=a1n/a0n; a2=a2n/a0n; x1=x2=y1=y2=0;
}
float Biquad::process(float x){ float y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2; x2=x1;x1=x;y2=y1;y1=y; return y; }
void Biquad::processBlock(float* d,int n){ for(int i=0;i<n;++i) d[i]=process(d[i]); }
void Compressor::set(double thrDb,double r,double aMs,double rMs,double sr){ thr=std::pow(10.0,thrDb/20.0); ratio=r; attack=std::exp(-1.0/(aMs/1000.0*sr)); release=std::exp(-1.0/(rMs/1000.0*sr)); env=0; }
float Compressor::process(float x){
  double ax=std::abs(x); double coeff = ax>env?attack:release; env=coeff*env+(1-coeff)*ax;
  double gain=1; if(env>thr) gain=thr+(env-thr)/ratio; gain/=std::max(env,1e-9); if(env<=thr) gain=1;
  return x*(float)std::min(gain,1.0);
}
void Limiter::set(double ceilDb,double sr){ ceiling=std::pow(10.0,ceilDb/20.0); release=std::exp(-1.0/(0.05*sr)); env=0; }
float Limiter::process(float x){
  double ax=std::abs(x); env=std::max(ax, env*release);
  double g = env>ceiling ? ceiling/env : 1.0;
  return x*(float)g;
}
void DelayEffect::set(double t,double fb,double m,double sr){ buf_.assign(std::max(1,(int)(t*sr)),0.f); pos=0; fb=fb; mix=m; }
void DelayEffect::processBlock(float* d,int n){ if(buf_.empty()) return; for(int i=0;i<n;++i){ float delayed=buf_[pos]; buf_[pos]=d[i]+delayed*(float)fb; d[i]=d[i]*(1-mix)+delayed*(float)mix; pos=(pos+1)%buf_.size(); } }
void SimpleReverb::set(double m,double sr){ buf_.assign(std::max(1,(int)(0.12*sr)),0.f); pos=0; mix=m; }
void SimpleReverb::processBlock(float* d,int n){ if(buf_.empty()) return; for(int i=0;i<n;++i){ float delayed=buf_[pos]; buf_[pos]=d[i]+delayed*0.6f; d[i]=d[i]*(1-mix)+delayed*(float)mix; pos=(pos+1)%buf_.size(); } }
void applyGain(AudioBuffer& b,float g){ for(int c=0;c<b.channels();++c) for(int i=0;i<b.samples();++i) b.at(c,i)*=g; }
void applyPan(AudioBuffer& b,float pan){ if(b.channels()<2) return; float l=std::cos((pan+1)*M_PI/4), r=std::sin((pan+1)*M_PI/4); for(int i=0;i<b.samples();++i){ b.at(0,i)*=l; b.at(1,i)*=r; } }
} // namespace nova
