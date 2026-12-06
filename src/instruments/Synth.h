#pragma once
#include "audio/AudioBuffer.h"
#include "composer/Midi.h"
#include <vector>
namespace nova {
enum class Wave { Sine, Saw, Square };
class Adsr { public: void set(double a,double d,double s,double r,double sr); float next(); void noteOn(); void noteOff(); private: double a=0.01,d=0.1,s=0.7,r=0.2,sr=48000,phase=0; int state=0; };
class SynthVoice {
public:
  void setWave(Wave w){ wave_=w; }
  void renderNote(AudioBuffer& out, const MidiNote& note, double ticksPerSecond, int offsetSamples);
private:
  Wave wave_ = Wave::Saw; Adsr env_;
};
void renderMidi(AudioBuffer& out, const std::vector<MidiNote>& notes, Wave wave, double ticksPerSecond);
} // namespace nova
