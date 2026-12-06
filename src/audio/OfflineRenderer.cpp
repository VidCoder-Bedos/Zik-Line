#include "audio/OfflineRenderer.h"
namespace nova {
AudioBuffer renderOffline(const AudioGraph& g, int ch, int n, SampleRate sr){ AudioBuffer b(ch,n,sr); g.render(b); return b; }
} // namespace nova
