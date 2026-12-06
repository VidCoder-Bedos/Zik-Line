#include "instruments/Preset.h"
#include <fstream>
#include <sstream>
namespace nova {
bool savePreset(const std::string& path, const SynthPreset& p){
  std::ofstream f(path); if(!f) return false;
  int w = p.wave==Wave::Sine?0:(p.wave==Wave::Saw?1:2);
  f<<"{\"format\":\"nova-preset\",\"version\":1,\"name\":\""<<p.name<<"\",\"wave\":"<<w<<",\"gain\":"<<p.gain<<"}\n"; return (bool)f;
}
bool loadPreset(const std::string& path, SynthPreset& out){
  std::ifstream f(path); if(!f) return false; std::stringstream ss; ss<<f.rdbuf(); std::string s=ss.str();
  if(s.find("nova-preset")==std::string::npos) return false;
  auto numAfter=[&](const std::string& k){ size_t p=s.find(k); if(p==std::string::npos) return 0.0; p=s.find(':',p); return p==std::string::npos?0.0:std::stod(s.substr(p+1)); };
  size_t np=s.find("\"name\""); size_t q1=s.find('"',s.find(':',np)+1); size_t q2=s.find('"',q1+1);
  out.name = q1==std::string::npos?"":s.substr(q1+1,q2-q1-1);
  int w=(int)numAfter("\"wave\""); out.wave = w==0?Wave::Sine:(w==1?Wave::Saw:Wave::Square); out.gain=(float)numAfter("\"gain\"");
  return true;
}
} // namespace nova
