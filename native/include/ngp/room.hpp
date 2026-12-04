#pragma once

#include "ngp/replay.hpp"

#include <cstddef>

namespace ngp {

class Room;

// Called after a completed tick. The room remains owned by the caller.
class RoomObserver {
public:
    virtual ~RoomObserver() = default;
    virtual void frame(const Room& room, std::uint8_t actions) noexcept = 0;
};

// Positions are the top-left corner in 1/256-pixel units.
struct RoomHero {
    static constexpr int width = 12 * 256, height = 32 * 256;
    int x = 0;
    int y = 0;
    bool grounded = false;
    int armour = 1;
    int invuln = 0;
    int body_height = height;
};

struct RoomProjectile {
    static constexpr int width = 16 * 256, height = 3 * 256;
    int x;
    int y;
    bool stuck;
    int direction;
    int ticks_left;
    // A fan shares the launch tick as its volley id, even after a weapon swap.
    bool knife = false;
    int vy = 0;
    std::uint64_t volley = 0;
    static constexpr int knife_width = 10 * 256;
    int body_width() const { return knife ? knife_width : width; }
};

// Kept for C++ callers of the original spear-only room.
using RoomSpear = RoomProjectile;

// A placed knife pickup. Its collision box stands bottom-centred on the tile.
struct RoomWeaponPickup {
    static constexpr int size = 12 * 256;
    int x, y;
    bool taken = false;
};

struct RoomHollow {
    static constexpr int width = 12 * 256, height = 28 * 256;
    int x, y, direction, rise_ticks;
    std::size_t spawner;
    int vy = 0;
};

// One 60 Hz walking, jumping and spear-throwing room, shared by replay and player hosts.
class Room {
public:
    static constexpr int tile_size = 16 * 256;
    Room(std::string_view level, JumpMode jump_mode, std::optional<ReplayStart> start = {}, std::int64_t seed = 1);
    void step(std::uint8_t actions);
    void step(std::uint8_t actions, RoomObserver* observer) {
        step(actions);
        if (observer) observer->frame(*this, actions);
    }

    std::uint64_t tick() const { return tick_; }
    const RoomHero& hero() const { return hero_; }
    int facing() const { return facing_; }
    bool climbing() const { return climbing_; }
    const std::vector<RoomProjectile>& projectiles() const { return projectiles_; }
    const std::vector<RoomProjectile>& spears() const { return projectiles(); }
    const std::vector<std::string_view>& events() const { return events_; }

    // Nonempty IDs refer to static, null-terminated literals. An empty spare has no ID.
    std::string_view active_weapon() const { return active_weapon_; }
    std::string_view spare_weapon() const { return spare_weapon_; }
    const std::vector<RoomWeaponPickup>& weapon_pickups() const { return weapon_pickups_; }

    bool has_encounter() const { return !spawners_.empty(); }
    const std::vector<RoomHollow>& hollows() const { return hollows_; }
    std::int64_t score() const { return score_; }
    int hit_stop() const { return hit_stop_; }
    std::int64_t lives() const { return lives_; }
    std::string_view mode() const { return game_over_ ? "gameover" : death_ticks_ > 0 ? "dying" : "play"; }

    int columns() const { return static_cast<int>(rows_.front().size()); }
    int rows() const { return static_cast<int>(rows_.size()); }
    char tile(int column, int row) const;

private:
    enum class Floor { solids_only, tiles, tiles_and_spears };
    bool ladder(int column, int row) const;
    bool supports_feet(int column, int row) const;
    static int fall_speed(int vy);
    bool solid_column(int column, int y, int h) const;
    bool overlaps_solid(int x, int y, int w, int h) const;
    std::optional<int> landing(int x, int w, int bottom, int next_bottom, Floor floor) const;
    bool move_body(int& x, int& y, int w, int h, int vx, int& vy, Floor floor, bool& grounded);
    bool move_hero(int vx, Floor floor = Floor::tiles_and_spears);
    void set_height(int height);
    bool stand_up();
    bool grab_ladder(bool up, bool down);
    void update_climb(std::uint8_t actions, int pressed, int direction);
    void update_air(int direction);
    void throw_weapon(bool crouched);
    bool advance_projectile(RoomProjectile& projectile);

    struct Spawner { int tx, ty, cooldown = 0, spawned = 0; bool alive = false; };
    void collect_weapon_pickups();
    void update_hollows();
    void resolve_hollow_hits();
    void reset_hollows();
    void release_hollow(const RoomHollow& enemy);
    std::uint32_t random();
    void hurt_hero(int source_x);
    void advance_hurt();
    void kill_hero();
    bool advance_death(std::uint8_t actions);
    void reset_hero();
    void update_hero(std::uint8_t actions);

    std::vector<RoomWeaponPickup> weapon_pickups_;
    std::string_view active_weapon_ = "spear", spare_weapon_{};
    std::vector<Spawner> spawners_;
    std::vector<RoomHollow> hollows_;
    std::uint32_t rng_;
    std::int64_t score_ = 0;
    int hit_stop_ = 0;
    std::uint8_t press_latch_ = 0;
    std::int64_t lives_ = 3;
    int death_ticks_ = 0, knockback_vx_ = 0;
    bool hurt_ = false, game_over_ = false;
    RoomHero spawn_hero_;
    std::vector<std::string> rows_;
    JumpMode jump_mode_;
    RoomHero hero_;
    std::vector<RoomProjectile> projectiles_;
    std::vector<std::string_view> events_;
    std::uint64_t tick_ = 0;
    std::uint8_t previous_input_ = 0;
    int facing_ = 1;
    int vy_ = 0;
    int jump_vx_ = 0;
    int cooldown_ = 0;
    bool airborne_ = false, climbing_ = false;
};

} // namespace ngp
