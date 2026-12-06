#include <iostream>
#include <string>
#include "audio/WavIO.h"
#include "audio/AudioGraph.h"
#include "audio/OfflineRenderer.h"
#include "audio/Mixer.h"
#include "dsp/Dsp.h"
#include "instruments/Synth.h"
#include "composer/HarmonicEngine.h"
#include "composer/DrumSequencer.h"
#include "composer/MidiFile.h"
#include "core/Project.h"
#include "ai/MusicAnalysis.h"
int main(int argc, char** argv) {
  std::string cmd = argc > 1 ? argv[1] : "help";
  if (cmd == "version") { std::cout << "NOVA Studio Ultimate 0.2.0 (Phase 2)\n"; return 0; }
  if (cmd == "render-demo") {
    std::string out = argc > 2 ? argv[2] : "nova_demo.wav";
    auto notes = nova::generateProgression(60, nova::Scale::Major, 120, 2);
    nova::AudioBuffer buf(2, 48000*4, 48000);
    nova::renderMidi(buf, notes, nova::Wave::Saw, 480.0);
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
  if (cmd == "export-midi") {
    std::string out = argc > 2 ? argv[2] : "demo.mid";
    auto notes = nova::generateProgression(60, nova::Scale::Major, 120, 2);
    bool ok = nova::writeMidiFile(out, notes, 120);
    std::cout << "midi exported=" << ok << " notes=" << notes.size() << " to " << out << "\n"; return ok?0:1;
  }
  if (cmd == "mixdown") {
    std::string out = argc > 2 ? argv[2] : "mixdown.wav";
    nova::Project p; p.bpm = 120;
    nova::Track t; t.name = "Piano"; t.notes = nova::generateProgression(60, nova::Scale::Major, 120, 2);
    p.tracks.push_back(t);
    auto mix = nova::mixProject(p);
    bool ok = nova::writeWav(out, mix);
    std::cout << "mixdown=" << ok << " rms=" << mix.rms() << " to " << out << "\n"; return ok?0:1;
  }
  std::cout << "NOVA Studio Ultimate\nUsage:\n  nova version\n  nova render-demo [out.wav]\n  nova new-project [out.json]\n  nova export-midi [out.mid]\n  nova mixdown [out.wav]\n";
  return 0;
}
