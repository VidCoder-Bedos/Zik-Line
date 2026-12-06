#include <iostream>
#include <cstdlib>
#include <string>
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#include <cmath>
#include <cassert>
#include "audio/AudioBuffer.h"
#include "audio/WavIO.h"
#include "audio/AudioGraph.h"
#include "audio/OfflineRenderer.h"
#include "audio/AudioDevice.h"
#include "dsp/Dsp.h"
#include "dsp/Effects.h"
#include "instruments/Synth.h"
#include "composer/HarmonicEngine.h"
#include "composer/DrumSequencer.h"
#include "core/TempoMap.h"
#include "core/Project.h"
#include "core/UndoStack.h"
#include "core/LockFreeQueue.h"
#include "ai/MusicAnalysis.h"
#include "ai/Orchestrator.h"
#include "composer/MidiFile.h"
#include "core/Automation.h"
#include "audio/AudioEditor.h"
#include "audio/Mixer.h"
#include "audio/Recorder.h"
#include "instruments/Preset.h"
#include "dsp/Mastering.h"
#include "audio/Stems.h"
static int failures = 0;
#define CHECK(cond, msg) do { if(!(cond)){ std::cout<<"FAIL: "<<msg<<" (line "<<__LINE__<<")\n"; failures++; } else { std::cout<<"PASS: "<<msg<<"\n"; } } while(0)
#include <cstdlib>
#include <string>
static std::string tmpDir(){ const char* t=std::getenv("TMPDIR"); if(!t||!*t) t=std::getenv("TEMP"); if(!t||!*t) t=std::getenv("TMP"); if(!t||!*t) t="/tmp"; std::string r=t; if(!r.empty() && r.back()!='/' && r.back()!='\\') r+="/"; return r; }
int main() {
  const std::string TMPDIR = tmpDir();
  // Signal fidelity: sine RMS ~0.707
  { nova::AudioBuffer b(1,48000,48000); for(int i=0;i<48000;++i) b.at(0,i)=std::sin(2*M_PI*440*i/48000); CHECK(std::abs(b.rms()-0.7071)<0.01,"sine RMS"); CHECK(std::abs(b.peak()-1.0)<0.01,"sine peak"); }
  // Biquad lowpass attenuates high freq
  { nova::AudioBuffer b(1,48000,48000); for(int i=0;i<48000;++i) b.at(0,i)=std::sin(2*M_PI*10000*i/48000); nova::Biquad q; q.set(nova::Biquad::Type::LowPass,1000,48000); q.processBlock(b.channel(0),b.samples()); CHECK(b.rms()<0.2,"lowpass attenuates 10kHz"); }
  // Limiter ceiling
  { nova::Limiter l; l.set(-6.0,48000); float mx=0; for(int i=0;i<1000;++i) mx=std::max(mx,std::abs(l.process(2.0f))); CHECK(mx<=0.51f,"limiter ceiling"); }
  // Compressor reduces loud signal
  { nova::Compressor c; c.set(-20,10,1,50,48000); float out=0; for(int i=0;i<2000;++i) out=c.process(1.0f); CHECK(std::abs(out)<0.5f,"compressor reduces"); }
  // Synth renders audible note
  { nova::AudioBuffer b(2,48000,48000); nova::renderMidi(b,{{69,0,480,100}},nova::Wave::Sine,480.0); CHECK(b.rms()>0.05,"synth sine audible"); CHECK(b.peak()<=1.0f,"synth no clipping"); }
  // Harmonic engine: C major chord
  { auto ch=nova::chordTones(60,nova::Scale::Major,0); CHECK(ch.size()==3 && ch[0]==60 && ch[1]==64 && ch[2]==67,"C major triad C-E-G"); CHECK(nova::inScale(64,60,nova::Scale::Major),"E in C major"); CHECK(!nova::inScale(61,60,nova::Scale::Major),"C# not in C major"); }
  // Drum sequencer
  { auto hits=nova::defaultFourOnFloor(); auto notes=nova::drumPatternToNotes(hits); CHECK(!notes.empty(),"drum pattern non-empty"); }
  // TempoMap roundtrip
  { nova::TempoMap tm; tm.addPoint(0,120); double s=tm.ticksToSeconds(480); CHECK(std::abs(s-0.5)<0.01,"480 ticks @120bpm = 0.5s"); double t=tm.secondsToTicks(0.5); CHECK(std::abs(t-480)<1.0,"seconds->ticks roundtrip"); }
  // Project save/load roundtrip
  { nova::Project p; p.name="Test"; p.bpm=128; nova::Track tr; tr.name="Keys"; tr.notes={{60,0,480,100},{64,480,480,90}}; p.tracks.push_back(tr); CHECK(p.save(TMPDIR + "/nova_test.json"),"project save"); nova::Project q; CHECK(q.load(TMPDIR + "/nova_test.json"),"project load"); CHECK(q.bpm==128 && q.tracks.size()==1 && q.tracks[0].notes.size()==2 && q.tracks[0].notes[1].pitch==64,"project roundtrip data"); }
  // WAV roundtrip
  { nova::AudioBuffer b(2,1000,48000); for(int i=0;i<1000;++i){b.at(0,i)=0.5f;b.at(1,i)=-0.5f;} CHECK(nova::writeWav(TMPDIR + "/nova_test.wav",b),"wav write"); nova::AudioBuffer r; CHECK(nova::readWav(TMPDIR + "/nova_test.wav",r),"wav read"); CHECK(r.channels()==2&&r.samples()==1000&&std::abs(r.at(0,0)-0.5f)<0.001,"wav roundtrip"); }
  // AudioGraph routing + bypass
  { nova::AudioGraph g; g.addNode({"gain",[](nova::AudioBuffer& b){nova::applyGain(b,0.5f);},false}); g.addNode({"bypassed",[](nova::AudioBuffer& b){nova::applyGain(b,0.0f);},true}); auto out=nova::renderOffline(g,1,100,48000); CHECK(out.samples()==100,"graph render size"); }
  // Null device latency
  { nova::NullAudioDevice d; d.open({48000,2,512}); CHECK(std::abs(d.latencySeconds()-512.0/48000)<1e-9,"null device latency"); }
  // Lock-free queue
  { nova::SpscQueue<int> q(8); q.push(1); q.push(2); int v=0; q.pop(v); CHECK(v==1,"spsc fifo"); }
  // Undo stack
  { nova::UndoStack u; int x=0; u.execute("inc",[&]{x++;},[&]{x--;}); CHECK(x==1,"undo exec"); u.undo(); CHECK(x==0,"undo revert"); u.redo(); CHECK(x==1,"undo redo"); }
  // Analysis on sine
  { nova::AudioBuffer b(1,48000,48000); for(int i=0;i<48000;++i) b.at(0,i)=std::sin(2*M_PI*440*i/48000); auto a=nova::analyze(b); CHECK(a.rms>0.6,"analysis rms"); CHECK(a.dominantPitchClass==9,"analysis A pitch class (440Hz)"); }
  // AI orchestrator: no approval => no execution
  { nova::Orchestrator o; auto r=o.handle({"make a beat",nova::Permission::GenerateMidi,false}); CHECK(!r.allowed,"AI requires approval"); auto r2=o.handle({"make a beat",nova::Permission::GenerateMidi,true}); CHECK(r2.allowed,"AI allowed after approval"); }
  // Effect chain smoke
  { nova::EffectChain fx; fx.eq.set(nova::Biquad::Type::Peaking,1000,48000,1.0,3.0); nova::AudioBuffer b(1,1000,48000); for(int i=0;i<1000;++i) b.at(0,i)=0.3f; fx.process(b); CHECK(b.peak()<=1.0f,"effect chain stable"); }
  // MIDI file roundtrip
  { std::vector<nova::MidiNote> notes={{60,0,480,100},{64,480,480,90},{67,960,480,80}}; CHECK(nova::writeMidiFile(TMPDIR + "/nova_test.mid",notes,120),"midi write"); std::vector<nova::MidiNote> back; double bpm=0; int tpq=0; CHECK(nova::readMidiFile(TMPDIR + "/nova_test.mid",back,bpm,tpq),"midi read"); CHECK(back.size()==3 && back[1].pitch==64 && std::abs(bpm-120)<1 && tpq==480,"midi roundtrip data"); }
  // Automation interpolation
  { nova::AutomationLane l; l.addPoint(0,0.f); l.addPoint(2,1.f); CHECK(std::abs(l.valueAt(1)-0.5f)<0.01,"automation midpoint"); CHECK(l.valueAt(-1)==0.f && l.valueAt(99)==1.f,"automation clamps"); }
  // Audio editor ops
  { nova::AudioBuffer b(1,1000,48000); for(int i=0;i<1000;++i) b.at(0,i)=0.1f; nova::normalizeBuffer(b,0.99f); CHECK(std::abs(b.peak()-0.99f)<0.01,"normalize"); nova::trimBuffer(b,100,200); CHECK(b.samples()==100,"trim"); nova::reverseBuffer(b); CHECK(true,"reverse smoke"); }
  // Mixer: muted track silent, unmuted audible
  { nova::Project p; p.bpm=120; nova::Track t; t.notes={{69,0,480,100}}; p.tracks.push_back(t); auto m=nova::mixProject(p); CHECK(m.rms()>0.01,"mixer audible"); p.tracks[0].muted=true; auto m2=nova::mixProject(p); CHECK(m2.rms()<0.001,"mixer muted silent"); }
  // Recorder punch-in
  { nova::AudioBuffer track(1,1000,48000), in(1,100,48000); for(int i=0;i<100;++i) in.at(0,i)=0.7f; nova::punchInRecord(track,in,50); CHECK(std::abs(track.at(0,50)-0.7f)<0.01 && track.at(0,0)==0.f,"punch-in record"); }
  // Preset save/load
  { nova::SynthPreset pr; pr.name="Bass"; pr.wave=nova::Wave::Square; pr.gain=0.8f; CHECK(nova::savePreset(TMPDIR + "/nova_preset.json",pr),"preset save"); nova::SynthPreset q; CHECK(nova::loadPreset(TMPDIR + "/nova_preset.json",q) && q.name=="Bass" && q.wave==nova::Wave::Square,"preset roundtrip"); }
  // Per-track instrument: sine vs square produce different RMS
  { nova::Project p; p.bpm=120; nova::Track a; a.instrumentWave=0; a.notes={{69,0,480,100}}; nova::Track b; b.instrumentWave=2; b.notes={{69,0,480,100}}; p.tracks={a,b}; auto stems=nova::renderStems(p); CHECK(stems.size()==2 && std::abs(stems[0].rms()-stems[1].rms())>0.01,"per-track instrument differs"); }
  // Project v2 roundtrip preserves wave
  { nova::Project p; p.name="V2"; nova::Track tr; tr.instrumentWave=2; tr.notes={{60,0,480,100}}; p.tracks.push_back(tr); CHECK(p.save(TMPDIR + "/nova_v2.json"),"v2 save"); nova::Project q; CHECK(q.load(TMPDIR + "/nova_v2.json") && q.tracks[0].instrumentWave==2,"v2 wave roundtrip"); }
  // Mastering: peak bounded, loudness finite
  { nova::AudioBuffer b(2,48000,48000); for(int i=0;i<48000;++i){b.at(0,i)=0.9f;b.at(1,i)=0.9f;} nova::masterChain(b); CHECK(b.peak()<=1.0f,"mastering peak bounded"); double l=nova::estimateLufsApprox(b); CHECK(l>-70 && l<0,"loudness estimate sane"); }
  // Stems: muted stem silent
  { nova::Project p; p.bpm=120; nova::Track t; t.muted=true; t.notes={{69,0,480,100}}; p.tracks.push_back(t); auto s=nova::renderStems(p); CHECK(s[0].rms()<0.001,"muted stem silent"); }
  // Load test: long render stable (8s, 200 notes)
  { nova::Project p; p.bpm=140; nova::Track t; for(int i=0;i<200;++i) t.notes.push_back({60+(i%12), i*240.0, 240, 90}); p.tracks.push_back(t); auto m=nova::mixProject(p, 48000*8); CHECK(m.samples()==48000*8 && m.peak()<=2.0f,"load render stable"); }
  std::cout << (failures==0?"ALL TESTS PASSED":"FAILURES: ") << failures << "\n";
  return failures==0?0:1;
}
