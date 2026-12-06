#include "core/Project.h"
#include <fstream>
#include <sstream>
namespace nova {
// Minimal, versioned JSON project format (nova-project v1). Hand-written, no external JSON dep.
bool Project::save(const std::string& path) const {
  std::ofstream f(path); if(!f) return false;
  f<<"{\"format\":\"nova-project\",\"version\":2,\"name\":\""<<name<<"\",\"bpm\":"<<bpm<<",\"sampleRate\":"<<sampleRate<<",\"tracks\":[";
  for(size_t t=0;t<tracks.size();++t){ auto& tr=tracks[t]; if(t) f<<",";
    f<<"{\"name\":\""<<tr.name<<"\",\"gain\":"<<tr.gain<<",\"pan\":"<<tr.pan<<",\"muted\":"<<(tr.muted?"true":"false")<<",\"wave\":"<<tr.instrumentWave<<",\"notes\":[";
    for(size_t i=0;i<tr.notes.size();++i){ auto& n=tr.notes[i]; if(i) f<<","; f<<"{\"pitch\":"<<n.pitch<<",\"start\":"<<n.startTick<<",\"len\":"<<n.lengthTicks<<",\"vel\":"<<n.velocity<<"}"; }
    f<<"]}";
  }
  f<<"]}\n"; return (bool)f;
}
static std::string readAll(const std::string& p){ std::ifstream f(p); std::stringstream ss; ss<<f.rdbuf(); return ss.str(); }
static double numAfter(const std::string& s,const std::string& key,size_t from=0){ size_t p=s.find(key,from); if(p==std::string::npos) return 0; p=s.find(':',p); return p==std::string::npos?0:std::stod(s.substr(p+1)); }
static std::string strAfter(const std::string& s,const std::string& key,size_t from=0){ size_t p=s.find(key,from); if(p==std::string::npos) return ""; p=s.find('"',s.find(':',p)+1); size_t e=s.find('"',p+1); return e==std::string::npos?"":s.substr(p+1,e-p-1); }
bool Project::load(const std::string& path) {
  std::string s=readAll(path); if(s.empty()||s.find("nova-project")==std::string::npos) return false;
  name=strAfter(s,"\"name\""); bpm=numAfter(s,"\"bpm\""); sampleRate=numAfter(s,"\"sampleRate\"");
  tracks.clear(); size_t pos=0;
  while(true){ size_t tp=s.find("\"name\"",pos); if(tp==std::string::npos) break;
    // skip project-level name (first occurrence is project name): track names follow "tracks"
    size_t tracksPos=s.find("\"tracks\""); if(tp<tracksPos) { pos=tp+6; continue; }
    Track tr; tr.name=strAfter(s,"\"name\"",pos); tr.gain=(float)numAfter(s,"\"gain\"",pos); tr.pan=(float)numAfter(s,"\"pan\"",pos); tr.instrumentWave=(int)numAfter(s,"\"wave\"",pos);
    size_t notesPos=s.find("\"notes\"",pos); size_t endPos=s.find("]}",notesPos); if(endPos==std::string::npos) endPos=s.size();
    size_t np=notesPos;
    while(true){ size_t pp=s.find("\"pitch\"",np); if(pp==std::string::npos||pp>endPos) break;
      MidiNote n; n.pitch=(int)numAfter(s,"\"pitch\"",pp); n.startTick=numAfter(s,"\"start\"",pp); n.lengthTicks=numAfter(s,"\"len\"",pp); n.velocity=(int)numAfter(s,"\"vel\"",pp);
      tr.notes.push_back(n); np=pp+7; }
    tracks.push_back(tr); pos=endPos+2;
  }
  return true;
}
} // namespace nova
