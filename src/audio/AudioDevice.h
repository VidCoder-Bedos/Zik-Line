#pragma once
#include "core/Types.h"
namespace nova {
// Abstraction over host audio backends. Real WASAPI/ASIO/JUCE adapters plug in here.
// NullAudioDevice is used for tests and headless rendering — never fakes hardware.
class AudioDevice {
public:
  virtual ~AudioDevice() = default;
  virtual bool open(const AudioFormat& fmt) = 0;
  virtual void close() = 0;
  virtual bool isOpen() const = 0;
  virtual double latencySeconds() const = 0;
  virtual std::string name() const = 0;
};
class NullAudioDevice : public AudioDevice {
public:
  bool open(const AudioFormat& f) override { fmt_ = f; open_ = true; return true; }
  void close() override { open_ = false; }
  bool isOpen() const override { return open_; }
  double latencySeconds() const override { return open_ ? (double)fmt_.blockSize / fmt_.sampleRate : 0; }
  std::string name() const override { return "NullAudioDevice (headless)"; }
private:
  AudioFormat fmt_; bool open_ = false;
};
} // namespace nova
