#include "instruments/Sampler.h"
#include <cmath>
namespace nova {
void Sampler::render(AudioBuffer& out,int off,double semis) const {
  if(!loaded()) return; double ratio=std::pow(2.0,semis/12.0);
  for(int i=0;i<sample_.samples();++i){ int di=off+(int)(i*ratio); if(di>=out.samples()) break; for(int c=0;c<std::min(out.channels(),sample_.channels());++c) out.at(c,di)+=sample_.at(c,i); }
}
} // namespace nova
