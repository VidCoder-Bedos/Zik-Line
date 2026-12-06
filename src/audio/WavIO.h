#pragma once
#include "audio/AudioBuffer.h"
#include <string>
namespace nova {
// Real RIFF WAV I/O: PCM 16/24/32-bit and IEEE float 32. No external deps.
bool writeWav(const std::string& path, const AudioBuffer& buf);
bool readWav(const std::string& path, AudioBuffer& out);
} // namespace nova
