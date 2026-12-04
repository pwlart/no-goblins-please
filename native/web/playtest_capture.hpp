#pragma once

// The offline browser build needs neither a file handle nor a worker. Export
// the applied action masks as replay v1; the matching core can trace them later.
#include "ngp/room.hpp"
#include <emscripten.h>
#include <optional>
#include <string>
#include <vector>

namespace ngp::web {

EM_JS(void, ngp_capture_state, (int reason), {
    Module['playtestReplay'].state(reason);
});

EM_JS(void, ngp_capture_save, (const unsigned char* frames, int count,
      const char* level, const char* revision, int has_start, int tx, int ty, int lives,
      int reason, int x, int y, int grounded, int climbing, int armour, int score,
      int final_lives, int enemies, int spears, const char* active, const char* spare), {
    const final = count ? {x, y, grounded: !!grounded, climbing: !!climbing, armour, score,
        lives: final_lives, enemies, spears} : null;
    if (final && active) final.inventory = {active: UTF8ToString(active), spare: spare ? UTF8ToString(spare) : null};
    Module['playtestReplay'].save(HEAPU8.subarray(frames, frames + count),
        UTF8ToString(level), UTF8ToString(revision), has_start ? {tx, ty, lives} : null,
        reason, final);
});

// Only used by the browser host, which starts every run with seed 1 and fixed jumps.
class Capture final : public RoomObserver {
    enum class State { empty, recording, downloaded, changed, limit };
    static constexpr int limit = 60 * 60 * 10; // Ten minutes of one byte per simulated tick.
    State state_ = State::empty;
    std::vector<std::uint8_t> frames_;
    std::string level_, revision_;
    std::optional<ReplayStart> start_;
    struct {
        int x{}, y{}, grounded{}, climbing{}, armour{}, score{}, lives{}, enemies{}, spears{};
        const char *active{}, *spare{}; // Static weapon names from the core.
    } last_;
    void finish(State state) noexcept {
        if (active()) {
            state_ = state;
            ngp_capture_state(static_cast<int>(state));
        }
    }
public:
    bool active() const noexcept { return state_ == State::recording; }

    void begin(std::string_view level, std::optional<ReplayStart> start, std::string_view revision) {
        frames_.clear();
        frames_.reserve(limit);
        level_ = level;
        revision_ = revision;
        start_ = start;
        last_ = {};
        state_ = State::recording;
        ngp_capture_state(static_cast<int>(state_));
    }
    void frame(const Room& room, std::uint8_t actions) noexcept override {
        frames_.push_back(actions); // Active observers have reserved the entire buffer.
        const auto& hero = room.hero();
        last_ = {hero.x, hero.y, hero.grounded, room.climbing(), hero.armour,
            static_cast<int>(room.score()), static_cast<int>(room.lives()),
            static_cast<int>(room.hollows().size()), static_cast<int>(room.projectiles().size()),
            room.weapon_pickups().empty() ? nullptr : room.active_weapon().data(),
            room.spare_weapon().empty() ? nullptr : room.spare_weapon().data()};
        if (frames_.size() == limit) finish(State::limit);
    }
    void stop() noexcept { finish(State::changed); }
    void download() {
        if (state_ == State::empty) return;
        finish(State::downloaded);
        const auto spawn = start_.value_or(ReplayStart{});
        ngp_capture_save(frames_.data(), static_cast<int>(frames_.size()), level_.c_str(), revision_.c_str(),
            start_.has_value(), spawn.tx, spawn.ty, spawn.lives, static_cast<int>(state_),
            last_.x, last_.y, last_.grounded, last_.climbing, last_.armour, last_.score,
            last_.lives, last_.enemies, last_.spears, last_.active, last_.spare);
    }
};
} // namespace ngp::web
