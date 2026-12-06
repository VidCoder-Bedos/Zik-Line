#pragma once
#include "composer/Midi.h"
#include <vector>
#include <string>
namespace nova {
enum class Scale { Major, Minor, Dorian, Mixolydian, PentatonicMajor, PentatonicMinor };
std::vector<int> scaleIntervals(Scale s);
std::string scaleName(Scale s);
std::vector<int> chordTones(int rootMidi, Scale s, int degree); // triad
std::vector<MidiNote> generateProgression(int rootMidi, Scale s, double bpm, int bars = 4);
bool inScale(int midiNote, int rootMidi, Scale s);
} // namespace nova
