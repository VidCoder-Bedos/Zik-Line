#pragma once
#include "composer/Midi.h"
#include <string>
#include <vector>
namespace nova {
struct Track {
  std::string name = "Track";
  float gain = 1.0f; float pan = 0.0f; bool muted = false;
  std::vector<MidiNote> notes;
};
struct Project {
  std::string name = "Untitled";
  double bpm = 120.0; double sampleRate = 48000.0;
  std::vector<Track> tracks;
  bool save(const std::string& path) const;
  bool load(const std::string& path);
};
} // namespace nova
