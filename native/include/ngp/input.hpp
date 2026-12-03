#pragma once

#include <cstdint>

namespace ngp::action {

// Replay v1 stores the browser's eight action bits in each input frame.
inline constexpr std::uint8_t left = 1, right = 2, up = 4, down = 8;
inline constexpr std::uint8_t jump = 16, throw_weapon = 32, pause = 64, swap = 128;
inline constexpr std::uint8_t all = left | right | up | down | jump | throw_weapon | pause | swap;

} // namespace ngp::action
