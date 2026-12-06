#include "composer/MidiFile.h"
#include <fstream>
#include <cstdint>
#include <cstring>
#include <algorithm>
namespace nova {
static void putU16(std::ofstream& f, uint16_t v){ unsigned char b[2]={(unsigned char)(v>>8),(unsigned char)v}; f.write((char*)b,2); }
static void putU32(std::ofstream& f, uint32_t v){ unsigned char b[4]={(unsigned char)(v>>24),(unsigned char)(v>>16),(unsigned char)(v>>8),(unsigned char)v}; f.write((char*)b,4); }
static void putVLQ(std::ofstream& f, uint32_t v){ unsigned char buf[5]; int n=0; buf[n++]=(unsigned char)(v&0x7F); v>>=7; while(v){ buf[n++]=(unsigned char)(0x80|(v&0x7F)); v>>=7; } for(int i=n-1;i>=0;--i) f.put((char)buf[i]); }
bool writeMidiFile(const std::string& path, const std::vector<MidiNote>& notes, double bpm, int tpq) {
  std::ofstream f(path, std::ios::binary); if(!f) return false;
  // Build event list: (tick, order, bytes). NoteOff before NoteOn at same tick.
  struct Ev { long tick; int order; unsigned char b[3]; int len; };
  std::vector<Ev> evs;
  for(auto& n: notes){ evs.push_back({(long)n.startTick, 1, {(unsigned char)0x90,(unsigned char)n.pitch,(unsigned char)n.velocity}, 3});
                       evs.push_back({(long)(n.startTick+n.lengthTicks), 0, {(unsigned char)0x80,(unsigned char)n.pitch,0}, 3}); }
  std::sort(evs.begin(), evs.end(), [](const Ev& a, const Ev& b){ return a.tick!=b.tick?a.tick<b.tick:a.order<b.order; });
  // Serialize track to temp buffer to know length
  std::string track; auto appendVLQ=[&](uint32_t v){ unsigned char buf[5]; int n=0; buf[n++]=(unsigned char)(v&0x7F); v>>=7; while(v){buf[n++]=(unsigned char)(0x80|(v&0x7F)); v>>=7;} for(int i=n-1;i>=0;--i) track.push_back((char)buf[i]); };
  uint32_t usPerQuarter=(uint32_t)(60000000.0/bpm);
  appendVLQ(0); track.push_back((char)0xFF); track.push_back((char)0x51); track.push_back((char)0x03);
  track.push_back((char)(usPerQuarter>>16)); track.push_back((char)(usPerQuarter>>8)); track.push_back((char)usPerQuarter);
  long last=0;
  for(auto& e: evs){ appendVLQ((uint32_t)(e.tick-last)); last=e.tick; for(int i=0;i<e.len;++i) track.push_back((char)e.b[i]); }
  appendVLQ(0); track.push_back((char)0xFF); track.push_back((char)0x2F); track.push_back((char)0x00);
  f.write("MThd",4); putU32(f,6); putU16(f,0); putU16(f,1); putU16(f,(uint16_t)tpq);
  f.write("MTrk",4); putU32(f,(uint32_t)track.size()); f.write(track.data(), track.size());
  return (bool)f;
}
static uint32_t getVLQ(std::ifstream& f){ uint32_t v=0; int c; do{ c=f.get(); if(c==EOF) break; v=(v<<7)|(c&0x7F);}while(c&0x80); return v; }
static uint16_t getU16(std::ifstream& f){ int a=f.get(),b=f.get(); return (uint16_t)((a<<8)|b); }
static uint32_t getU32(std::ifstream& f){ uint32_t v=0; for(int i=0;i<4;++i){int c=f.get(); v=(v<<8)|(unsigned char)c;} return v; }
bool readMidiFile(const std::string& path, std::vector<MidiNote>& out, double& bpmOut, int& tpqOut) {
  std::ifstream f(path, std::ios::binary); if(!f) return false;
  char id[4]; f.read(id,4); if(std::strncmp(id,"MThd",4)) return false;
  uint32_t hlen=getU32(f); uint16_t format=getU16(f); uint16_t ntrks=getU16(f); tpqOut=getU16(f);
  if(hlen>6) f.seekg(hlen-6, std::ios::cur);
  out.clear(); bpmOut=120.0;
  struct Active{ long start; int vel; }; std::vector<std::vector<Active>> active(16*128);
  // Simplify: map (channel,pitch) -> start/vel via arrays indexed [16][128]
  long startArr[16][128]; int velArr[16][128]; bool onArr[16][128]={};
  for(int c=0;c<16;++c) for(int p=0;p<128;++p){ startArr[c][p]=0; velArr[c][p]=0; }
  for(int t=0;t<ntrks;++t){
    f.read(id,4); uint32_t tlen=getU32(f); if(std::strncmp(id,"MTrk",4)){ f.seekg(tlen,std::ios::cur); continue; }
    long tick=0; int running=-1;
    for(uint32_t i=0;i<tlen && f;){
      size_t posBefore=(size_t)f.tellg();
      uint32_t delta=getVLQ(f); tick+=delta;
      int status=f.get(); if(status==EOF) break;
      if(status==0xFF){ int type=f.get(); uint32_t len=getVLQ(f);
        if(type==0x51 && len==3){ int a=f.get(),b=f.get(),c=f.get(); uint32_t us=(a<<16)|(b<<8)|c; if(us) bpmOut=60000000.0/us; }
        else f.seekg(len,std::ios::cur);
        running=-1;
      } else if(status==0xF0||status==0xF7){ uint32_t len=getVLQ(f); f.seekg(len,std::ios::cur); running=-1; }
      else {
        if(status<0x80){ // running status
          if(running<0) return false;
          int d1=status; int hi=running&0xF0; int ch=running&0x0F;
          if(hi==0xC0||hi==0xD0){ int d2=f.get(); (void)d1;(void)d2; }
          else { int d2=f.get(); int pitch=d1, vel=d2;
            if(hi==0x90&&vel>0){ startArr[ch][pitch]=tick; velArr[ch][pitch]=vel; onArr[ch][pitch]=true; }
            else if(hi==0x80||(hi==0x90&&vel==0)){ if(onArr[ch][pitch]){ out.push_back({pitch,(double)startArr[ch][pitch],(double)(tick-startArr[ch][pitch]),velArr[ch][pitch]}); onArr[ch][pitch]=false; } }
          }
        } else { running=status; int hi=status&0xF0; int ch=status&0x0F;
          if(hi==0xC0||hi==0xD0){ f.get(); }
          else { int d1=f.get(), d2=f.get(); int pitch=d1, vel=d2;
            if(hi==0x90&&vel>0){ startArr[ch][pitch]=tick; velArr[ch][pitch]=vel; onArr[ch][pitch]=true; }
            else if(hi==0x80||(hi==0x90&&vel==0)){ if(onArr[ch][pitch]){ out.push_back({pitch,(double)startArr[ch][pitch],(double)(tick-startArr[ch][pitch]),velArr[ch][pitch]}); onArr[ch][pitch]=false; } }
          }
        }
      }
      (void)posBefore;
    }
    (void)format;
  }
  return true;
}
} // namespace nova
