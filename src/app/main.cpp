#include <iostream>
#include <string>
#include "audio/WavIO.h"
#include "audio/AudioGraph.h"
#include "audio/OfflineRenderer.h"
#include "dsp/Dsp.h"
#include "instruments/Synth.h"
#include "composer/HarmonicEngine.h"
#include "composer/DrumSequencer.h"
#include "core/Project.h"
#include "ai/MusicAnalysis.h"
int main(int argc, char** argv) {
  std::string cmd = argc > 1 ? argv[1] : "help";
  if (cmd == "version") { std::cout << "NOVA Studio Ultimate 0.1.0 (Phase 1 foundations)\n"; return 0; }
  if (cmd == "render-demo") {
    std::string out = argc > 2 ? argv[2] : "nova_demo.wav";
    auto notes = nova::generateProgression(60, nova::Scale::Major, 120, 2);
    nova::AudioBuffer buf(2, 48000*4, 48000);
    nova::renderMidi(buf, notes, nova::Wave::Saw, 480.0); // 480 ticks/sec @120bpm
    nova::applyGain(buf, 0.5f);
    bool ok = nova::writeWav(out, buf);
    auto a = nova::analyze(buf);
    std::cout << "rendered " << out << " ok=" << ok << " rms=" << a.rms << " peak=" << a.peak << "\n";
    return ok ? 0 : 1;
  }
  if (cmd == "new-project") {
    nova::Project p; p.name = "Demo"; p.bpm = 120;
    nova::Track t; t.name = "Piano"; t.notes = nova::generateProgression(60, nova::Scale::Major, 120, 2);
    p.tracks.push_back(t);
    std::string out = argc > 2 ? argv[2] : "demo.nova.json";
    std::cout << "saved=" << p.save(out) << " to " << out << "\n"; return 0;
  }
  std::cout << "NOVA Studio Ultimate\nUsage:\n  nova version\n  nova render-demo [out.wav]\n  nova new-project [out.json]\n";
  return 0;
}
