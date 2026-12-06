#pragma once
// JUCE adapter placeholder (Phase 1+). JUCE is NOT vendored: it requires accepting
// JUCE commercial terms. When licensed, implement AudioDevice on top of
// juce::AudioDeviceManager (WASAPI/ASIO on Windows) in this file.
// See documentation/DEPENDENCIES_AND_LICENSES.md for the integration checklist.
namespace nova { inline const char* juceAdapterStatus() { return "JUCE adapter not built (NOVA_USE_JUCE=OFF)"; } }
