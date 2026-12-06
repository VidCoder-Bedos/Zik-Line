#pragma once
#include <atomic>
#include <cstddef>
#include <vector>
namespace nova {
// Single-producer / single-consumer lock-free ring buffer for audio-thread commands.
// Fixed capacity, preallocated: no allocation after construction.
template <typename T>
class SpscQueue {
public:
  explicit SpscQueue(size_t capacity = 1024) : buffer_(capacity + 1), cap_(capacity + 1) {}
  bool push(const T& v) {
    size_t head = head_.load(std::memory_order_relaxed);
    size_t next = (head + 1) % cap_;
    if (next == tail_.load(std::memory_order_acquire)) return false;
    buffer_[head] = v; head_.store(next, std::memory_order_release); return true;
  }
  bool pop(T& out) {
    size_t tail = tail_.load(std::memory_order_relaxed);
    if (tail == head_.load(std::memory_order_acquire)) return false;
    out = buffer_[tail]; tail_.store((tail + 1) % cap_, std::memory_order_release); return true;
  }
  size_t size() const { size_t h = head_.load(), t = tail_.load(); return (h + cap_ - t) % cap_; }
private:
  std::vector<T> buffer_; size_t cap_;
  std::atomic<size_t> head_{0}, tail_{0};
};
struct AudioCommand { enum class Type { SetGain, SetPan, SetBypass, SetTempo } type = Type::SetGain; int trackIndex = 0; float value = 0.f; };
} // namespace nova
