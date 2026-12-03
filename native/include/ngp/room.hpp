#pragma once

#include "ngp/replay.hpp"

namespace ngp {

// Positions are the top-left corner in 1/256-pixel units.
struct RoomHero {
    int x = 0;
    int y = 0;
    bool grounded = false;
};

struct RoomSpear {
    int x;
    int y;
    bool stuck;
    int direction;
    int ticks_left;
};

// One 60 Hz walking, jumping and spear-throwing room, shared by replay and player hosts.
class Room {
public:
    Room(std::string_view level, JumpMode jump_mode, std::optional<ReplayStart> start = {});
    void step(std::uint8_t actions);

    std::uint64_t tick() const { return tick_; }
    const RoomHero& hero() const { return hero_; }
    int facing() const { return facing_; }
    const std::vector<RoomSpear>& spears() const { return spears_; }
    const std::vector<std::string_view>& events() const { return events_; }

    int columns() const { return static_cast<int>(rows_.front().size()); }
    int rows() const { return static_cast<int>(rows_.size()); }
    char tile(int column, int row) const;

private:
    bool solid_column(int column, int y, int h) const;
    bool overlaps_solid(int x, int y, int w, int h) const;
    std::optional<int> landing(int bottom, int next_bottom) const;
    void move_hero(int vx);
    bool advance_spear(RoomSpear& spear);

    std::vector<std::string> rows_;
    JumpMode jump_mode_;
    RoomHero hero_;
    std::vector<RoomSpear> spears_;
    std::vector<std::string_view> events_;
    std::uint64_t tick_ = 0;
    std::uint8_t previous_input_ = 0;
    int facing_ = 1;
    int vy_ = 0;
    int jump_vx_ = 0;
    int cooldown_ = 0;
    bool airborne_ = false;
};

} // namespace ngp
