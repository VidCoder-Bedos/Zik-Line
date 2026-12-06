# TECHNICAL ARCHITECTURE
Modules: core (TempoMap PPQ=480, Project JSON v1, UndoStack, SPSC queue, Parameter smoothing),
audio (AudioBuffer, AudioGraph sequential routing, OfflineRenderer, WavIO PCM16/24/32+float32, AudioDevice iface + NullAudioDevice),
dsp (Biquad RBJ, Compressor, Limiter, Delay, SimpleReverb, gain/pan, EffectChain),
composer (MIDI notes, HarmonicEngine scales/triads/progressions, DrumSequencer),
instruments (Oscillator+ADSR synth, Sampler pitch-shift), ai (MusicAnalysis: RMS/centroid/autocorr pitch/tempo heuristic; Orchestrator permission gateway),
cloud (interfaces only), platform (JUCE adapter placeholder).
Audio-thread rules: no alloc/network/disk/AI/locks/logging; config changes via SPSC queue; graph prepared offline.
AI flow: understand → analyze → plan → verify → preview → approve → execute → history/undo. Cloud AI off by default.
