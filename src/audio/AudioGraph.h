#pragma once
#include "audio/AudioBuffer.h"
#include <functional>
#include <string>
#include <vector>
namespace nova {
struct GraphNode {
  std::string name;
  std::function<void(AudioBuffer&)> process; // in-place; must not allocate
  bool bypassed = false;
};
class AudioGraph {
public:
  int addNode(GraphNode node);
  void clear();
  void render(AudioBuffer& buf) const; // sequential order = routing order
  size_t size() const { return nodes_.size(); }
private:
  std::vector<GraphNode> nodes_;
};
} // namespace nova
