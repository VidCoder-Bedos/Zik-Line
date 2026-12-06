#pragma once
#include "instruments/Synth.h"
#include <string>
namespace nova {
struct SynthPreset { std::string name="Init"; Wave wave=Wave::Saw; float gain=0.5f; };
bool savePreset(const std::string& path, const SynthPreset& p);
bool loadPreset(const std::string& path, SynthPreset& out);
} // namespace nova
