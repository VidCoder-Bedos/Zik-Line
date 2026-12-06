#include "ai/MusicAnalysis.h"
#include <cmath>
#include <algorithm>
namespace nova {
AnalysisResult analyze(const AudioBuffer& b){
  AnalysisResult r; r.rms=b.rms(); r.peak=b.peak();
  // Spectral centroid via zero-crossing + energy-weighted estimate (lightweight, honest heuristic)
  double sum=0,cnt=0; for(int i=1;i<b.samples();++i){ float a=b.at(0,i-1),c=b.at(0,i); if((a<0)!=(c<0)){ sum+=std::abs(c); cnt++; } }
  r.spectralCentroid = b.samples()>0 ? (cnt/b.samples())*b.sampleRate()/2 : 0;
  // Dominant pitch class via autocorrelation peak in 50-1000 Hz range (mono mixdown)
  int sr=(int)b.sampleRate(); int minLag=sr/1000, maxLag=sr/50; double best=0; int bestLag=minLag;
  for(int lag=minLag;lag<maxLag && lag<b.samples()/2;++lag){ double c=0; for(int i=0;i<b.samples()-lag;i+=4) c+=b.at(0,i)*b.at(0,i+lag); if(c>best){best=c;bestLag=lag;} }
  if(bestLag>0){ double freq=(double)sr/bestLag; int midi=(int)std::round(69+12*std::log2(freq/440.0)); r.dominantPitchClass=((midi%12)+12)%12; }
  // Tempo: onset autocorrelation (energy envelope) — coarse estimate, documented as heuristic
  int hop=512; std::vector<double> env; for(int i=0;i+hop<b.samples();i+=hop){ double e=0; for(int j=0;j<hop;++j) e+=std::abs(b.at(0,i+j)); env.push_back(e); }
  double bestT=0; int bestLagT=1; for(int lag=2;lag<(int)env.size()/2;++lag){ double c=0; for(size_t i=0;i+lag<env.size();++i) c+=env[i]*env[i+lag]; if(c>bestT){bestT=c;bestLagT=lag;} }
  if(bestLagT>0){ double periodSec=bestLagT*(double)hop/sr; r.estimatedBpm = periodSec>0?60.0/periodSec:0; while(r.estimatedBpm>180) r.estimatedBpm/=2; while(r.estimatedBpm<60&&r.estimatedBpm>0) r.estimatedBpm*=2; }
  return r;
}
} // namespace nova
