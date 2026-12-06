#include <iostream>
#include <string>
#include "audio/WavIO.h"
#include "audio/AudioGraph.h"
#include "audio/OfflineRenderer.h"
#include "audio/Mixer.h"
#include "audio/Stems.h"
#include "dsp/Dsp.h"
#include "dsp/Mastering.h"
#include "instruments/Synth.h"
#include "composer/HarmonicEngine.h"
#include "composer/DrumSequencer.h"
#include "composer/MidiFile.h"
#include "core/Project.h"
#include "ai/MusicAnalysis.h"
static nova::Project demoProject() {
  nova::Project p; p.name="Demo"; p.bpm=120;
  nova::Track t; t.name="Piano"; t.instrumentWave=0; t.notes=nova::generateProgression(60,nova::Scale::Major,120,2);
  nova::Track b; b.name="Bass"; b.instrumentWave=2; b.notes={{36,0,960,110},{36,960,960,110},{41,1920,960,110},{43,2880,960,110}};
  p.tracks={t,b}; return p;
}
int main(int argc, char** argv) {
  std::string cmd = argc > 1 ? argv[1] : "help";
  if (cmd == "version") { std::cout << "NOVA Studio Ultimate 1.0.0-rc1 (core complete)\n"; return 0; }
  if (cmd == "render-demo") {
    std::string out = argc > 2 ? argv[2] : "nova_demo.wav";
    auto notes = nova::generateProgression(60, nova::Scale::Major, 120, 2);
    nova::AudioBuffer buf(2, 48000*4, 48000);
    nova::renderMidi(buf, notes, nova::Wave::Saw, 480.0);
    nova::applyGain(buf, 0.5f);
    bool ok = nova::writeWav(out, buf);
    std::cout << "rendered " << out << " ok=" << ok << " rms=" << buf.rms() << "\n"; return ok?0:1;
  }
  if (cmd == "new-project") { auto p=demoProject(); std::string out=argc>2?argv[2]:"demo.nova.json"; std::cout<<"saved="<<p.save(out)<<" to "<<out<<"\n"; return 0; }
  if (cmd == "export-midi") { std::string out=argc>2?argv[2]:"demo.mid"; auto n=nova::generateProgression(60,nova::Scale::Major,120,2); bool ok=nova::writeMidiFile(out,n,120); std::cout<<"midi="<<ok<<" to "<<out<<"\n"; return ok?0:1; }
  if (cmd == "mixdown") { std::string out=argc>2?argv[2]:"mixdown.wav"; auto mix=nova::mixProject(demoProject()); bool ok=nova::writeWav(out,mix); std::cout<<"mixdown="<<ok<<" rms="<<mix.rms()<<" to "<<out<<"\n"; return ok?0:1; }
  if (cmd == "master") { std::string out=argc>2?argv[2]:"master.wav"; auto mix=nova::mixProject(demoProject()); nova::masterChain(mix); bool ok=nova::writeWav(out,mix); std::cout<<"master="<<ok<<" peak="<<mix.peak()<<" lufs~="<<nova::estimateLufsApprox(mix)<<" to "<<out<<"\n"; return ok?0:1; }
  if (cmd == "export-stems") { std::string dir=argc>2?argv[2]:"stems"; auto stems=nova::renderStems(demoProject()); for(size_t i=0;i<stems.size();++i){ std::string f=dir+"_track"+std::to_string(i)+".wav"; nova::writeWav(f,stems[i]); std::cout<<"stem "<<f<<" rms="<<stems[i].rms()<<"\n"; } return 0; }
  std::cout << "NOVA Studio Ultimate 1.0.0-rc1\nUsage:\n  nova version | render-demo [wav] | new-project [json] | export-midi [mid] | mixdown [wav] | master [wav] | export-stems [prefix]\n";
  return 0;
}
