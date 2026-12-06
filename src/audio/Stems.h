#pragma once
#include "core/Project.h"
#include "audio/AudioBuffer.h"
#include <string>
#include <vector>
namespace nova {
// Render one stem per track (multitrack export). Returns buffers in track order.
std::vector<AudioBuffer> renderStems(const Project& project);
} // namespace nova
