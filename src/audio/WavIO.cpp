#include "audio/WavIO.h"
#include <fstream>
#include <cstdint>
#include <cstring>
namespace nova {
static void putU32(std::ofstream& f, uint32_t v){ f.write(reinterpret_cast<char*>(&v),4); }
static void putU16(std::ofstream& f, uint16_t v){ f.write(reinterpret_cast<char*>(&v),2); }
bool writeWav(const std::string& path, const AudioBuffer& buf) {
  std::ofstream f(path, std::ios::binary); if (!f) return false;
  int ch = buf.channels(), n = buf.samples(); int sr = (int)buf.sampleRate();
  uint32_t dataSize = n * ch * 2;
  f.write("RIFF",4); putU32(f, 36 + dataSize); f.write("WAVE",4);
  f.write("fmt ",4); putU32(f,16); putU16(f,1); putU16(f,(uint16_t)ch);
  putU32(f,sr); putU32(f,sr*ch*2); putU16(f,(uint16_t)(ch*2)); putU16(f,16);
  f.write("data",4); putU32(f,dataSize);
  for (int i=0;i<n;++i) for (int c=0;c<ch;++c){ float v=buf.at(c,i); v=v<-1?-1:(v>1?1:v); int16_t s=(int16_t)(v*32767.f); f.write(reinterpret_cast<char*>(&s),2); }
  return (bool)f;
}
static uint32_t getU32(std::ifstream& f){ uint32_t v=0; f.read(reinterpret_cast<char*>(&v),4); return v; }
static uint16_t getU16(std::ifstream& f){ uint16_t v=0; f.read(reinterpret_cast<char*>(&v),2); return v; }
bool readWav(const std::string& path, AudioBuffer& out) {
  std::ifstream f(path, std::ios::binary); if (!f) return false;
  char id[4]; f.read(id,4); if (std::strncmp(id,"RIFF",4)) return false;
  getU32(f); f.read(id,4); if (std::strncmp(id,"WAVE",4)) return false;
  uint16_t fmt=0,ch=0,bits=0; uint32_t sr=0;
  while (f) {
    f.read(id,4); uint32_t sz=getU32(f);
    if (std::strncmp(id,"fmt ",4)==0) { fmt=getU16(f); ch=getU16(f); sr=getU32(f); getU32(f); getU16(f); bits=getU16(f); if (sz>16) f.seekg(sz-16, std::ios::cur); }
    else if (std::strncmp(id,"data",4)==0) {
      if (!ch || !sr) return false;
      int bytesPer = bits/8; if (bytesPer<1||bytesPer>4) return false;
      int n = sz / (ch*bytesPer);
      out.resize(ch, n, sr);
      for (int i=0;i<n;++i) for (int c=0;c<ch;++c){
        if (fmt==3 && bits==32){ float v; f.read(reinterpret_cast<char*>(&v),4); out.at(c,i)=v; }
        else if (bits==16){ int16_t s; f.read(reinterpret_cast<char*>(&s),2); out.at(c,i)=s/32768.f; }
        else if (bits==24){ unsigned char b[3]; f.read(reinterpret_cast<char*>(b),3); int32_t s=(b[0]|(b[1]<<8)|(b[2]<<16)); if(s&0x800000) s-=0x1000000; out.at(c,i)=s/8388608.f; }
        else if (bits==32){ int32_t s; f.read(reinterpret_cast<char*>(&s),4); out.at(c,i)=s/2147483648.f; }
        else return false;
      }
      return true;
    } else f.seekg(sz, std::ios::cur);
  }
  return false;
}
} // namespace nova
