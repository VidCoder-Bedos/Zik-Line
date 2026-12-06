#pragma once
#include <functional>
#include <string>
#include <vector>
namespace nova {
class UndoStack {
public:
  void execute(std::string label, std::function<void()> redo, std::function<void()> undo);
  bool undo(); bool redo();
  size_t undoDepth() const { return undo_.size(); }
private:
  struct Entry { std::string label; std::function<void()> redo, undo; };
  std::vector<Entry> undo_, redo_;
};
} // namespace nova
