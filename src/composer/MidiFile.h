#pragma once
#include "composer/Midi.h"
#include <string>
#include <vector>
namespace nova {
// Standard MIDI File (SMF) import/export. Real binary format, no external deps.
// Supports format 0/1, note on/off, tempo meta. Other events are skipped safely.
bool writeMidiFile(const std::string& path, const std::vector<MidiNote>& notes, double bpm, int ticksPerQuarter = 480);
bool readMidiFile(const std::string& path, std::vector<MidiNote>& notesOut, double& bpmOut, int& tpqOut);
} // namespace nova
