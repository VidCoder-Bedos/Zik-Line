#pragma once
#include "composer/Midi.h"
#include <string>
#include <vector>
namespace nova {
struct Track {
  std::string name = "Track";
  float gain = 1.0f; float pan = 0.0f; bool muted = false;
  int instrumentWave = 1; // 0=sine 1=saw 2=square (per-track instrument)
  std::vector<MidiNote> notes;
};
struct Project {
  std::string name = "Untitled";
  double bpm = 120.0; double sampleRate = 48000.0;
  std::vector<Track> tracks;
  bool save(const std::string& path) const; // writes v2 (loads v1+v2)
  bool load(const std::string& path);
};
} // namespace nova
