#include "audio/Recorder.h"
namespace nova {
void punchInRecord(AudioBuffer& track, const AudioBuffer& input, int start){
  for(int c=0;c<std::min(track.channels(),input.channels());++c)
    for(int i=0;i<input.samples() && start+i<track.samples();++i) track.at(c,start+i)=input.at(c,i);
}
} // namespace nova
