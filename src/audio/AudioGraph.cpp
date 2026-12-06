#include "audio/AudioGraph.h"
namespace nova {
int AudioGraph::addNode(GraphNode n){ nodes_.push_back(std::move(n)); return (int)nodes_.size()-1; }
void AudioGraph::clear(){ nodes_.clear(); }
void AudioGraph::render(AudioBuffer& buf) const { for (auto& n : nodes_) if (!n.bypassed && n.process) n.process(buf); }
} // namespace nova
