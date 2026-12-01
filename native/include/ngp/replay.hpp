#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace ngp {

enum class JumpMode { fixed, air };

struct ReplayStart {
    std::int32_t tx;
    std::int32_t ty;
    std::int32_t lives;
};

struct InputRun {
    std::uint8_t actions;
    std::uint64_t count;
};

struct Replay {
    std::string level;
    std::int64_t seed;
    JumpMode jump_mode;
    std::optional<ReplayStart> start;
    std::vector<InputRun> inputs;
    std::uint64_t ticks;

    template<class Consumer>
    void for_each_frame(Consumer consume) const {
        for (const auto& run : inputs) {
            for (std::uint64_t tick = 0; tick < run.count; ++tick) {
                consume(run.actions);
            }
        }
    }
};

// Reads replay v1 in memory. Invalid documents throw before any frames are emitted.
Replay read_replay(std::string_view document);

} // namespace ngp
