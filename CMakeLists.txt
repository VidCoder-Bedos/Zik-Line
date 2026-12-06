cmake_minimum_required(VERSION 3.24)
project(NOVA_Studio_Ultimate VERSION 0.1.0 LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
option(NOVA_BUILD_TESTS "Build tests" ON)
option(NOVA_USE_JUCE "Use JUCE (requires license + FetchContent, off by default)" OFF)
option(NOVA_USE_ONNX "Use ONNX Runtime (off by default)" OFF)
add_library(nova_core STATIC
  src/core/TempoMap.cpp src/core/Project.cpp src/core/UndoStack.cpp
  src/audio/AudioBuffer.cpp src/audio/WavIO.cpp src/audio/AudioGraph.cpp src/audio/OfflineRenderer.cpp
  src/dsp/Dsp.cpp src/dsp/Effects.cpp
  src/composer/HarmonicEngine.cpp src/composer/DrumSequencer.cpp
  src/instruments/Synth.cpp src/instruments/Sampler.cpp
  src/ai/MusicAnalysis.cpp src/ai/Orchestrator.cpp
  src/composer/MidiFile.cpp src/core/Automation.cpp src/audio/AudioEditor.cpp src/audio/Mixer.cpp src/audio/Recorder.cpp src/instruments/Preset.cpp src/dsp/Mastering.cpp src/audio/Stems.cpp
)
target_include_directories(nova_core PUBLIC src)
if(MSVC)
  target_compile_options(nova_core PRIVATE /W4 /permissive-)
  target_compile_definitions(nova_core PRIVATE _USE_MATH_DEFINES NOMINMAX)
else()
  target_compile_options(nova_core PRIVATE -Wall -Wextra -Wpedantic)
endif()
add_executable(nova src/app/main.cpp)
target_link_libraries(nova PRIVATE nova_core)
if(NOVA_BUILD_TESTS)
  enable_testing()
  add_executable(nova_tests tests/test_main.cpp)
  target_link_libraries(nova_tests PRIVATE nova_core)
  add_test(NAME nova_tests COMMAND nova_tests)
endif()
# JUCE integration point (documented, not vendored): enable with -DNOVA_USE_JUCE=ON
# after accepting JUCE commercial terms and providing JUCE_DIR. See documentation/DEPENDENCIES_AND_LICENSES.md
if(NOVA_USE_JUCE)
  message(WARNING "NOVA_USE_JUCE=ON requires a licensed JUCE installation; see docs.")
endif()
