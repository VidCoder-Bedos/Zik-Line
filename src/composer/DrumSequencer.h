#pragma once
#include "composer/Midi.h"
#include <vector>
namespace nova {
struct DrumHit { int drum = 0; int step = 0; int velocity = 100; }; // drum: 0=kick 1=snare 2=hat 3=clap
std::vector<MidiNote> drumPatternToNotes(const std::vector<DrumHit>& hits, int stepsPerBar = 16, double ticksPerStep = 120);
std::vector<DrumHit> defaultFourOnFloor();
} // namespace nova
