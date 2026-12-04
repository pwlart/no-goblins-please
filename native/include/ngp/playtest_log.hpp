#pragma once

#include "ngp/room.hpp"

#include <filesystem>
#include <memory>

namespace ngp {

// Opt-in desktop recorder. Call from one producer thread. A frame observes a
// completed simulation step; input records describe only mapped game controls.
// Shutdown drains the worker. A missing end record means the file is incomplete.
class PlaytestLog final : public RoomObserver {
public:
    PlaytestLog(const std::filesystem::path& file, std::string_view revision,
                std::size_t queue_capacity = 4096);
    ~PlaytestLog() override;
    PlaytestLog(const PlaytestLog&) = delete;
    PlaytestLog& operator=(const PlaytestLog&) = delete;

    void run(std::string_view level, std::optional<ReplayStart> start = {},
             std::int64_t seed = 1, JumpMode jump = JumpMode::fixed) noexcept;
    void frame(const Room& room, std::uint8_t actions) noexcept override;
    void input(std::uint64_t tick, std::string_view device,
               std::string_view binding, int value) noexcept;
    void control(std::uint64_t tick, std::string_view event) noexcept;

    // Returns false if the output could not be written. The end record reports
    // dropped records or omitted entities even when the file itself is healthy.
    bool finish() noexcept;
private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

} // namespace ngp
