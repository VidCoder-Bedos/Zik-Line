#include "core/UndoStack.h"
namespace nova {
void UndoStack::execute(std::string label, std::function<void()> redo, std::function<void()> undo) {
  redo(); undo_.push_back({std::move(label), redo, undo}); redo_.clear();
}
bool UndoStack::undo() { if (undo_.empty()) return false; auto e = undo_.back(); undo_.pop_back(); e.undo(); redo_.push_back(e); return true; }
bool UndoStack::redo() { if (redo_.empty()) return false; auto e = redo_.back(); redo_.pop_back(); e.redo(); undo_.push_back(e); return true; }
} // namespace nova
