#include "ngp/room.hpp"

namespace ngp {
namespace {
constexpr int invulnerability_ticks = 90, death_delay = 90;
constexpr int knockback_x = 384, knockback_y = -640;
}

void Room::hurt_hero(int source_x) {
    if (hero_.invuln > 0 || death_ticks_ > 0 || game_over_) return;
    events_.push_back("hit");
    if (hero_.armour == 0) {
        kill_hero();
        return;
    }
    --hero_.armour;
    hero_.invuln = invulnerability_ticks;
    hurt_ = true;
    climbing_ = false;
    hero_.grounded = false;
    knockback_vx_ = hero_.x + RoomHero::width / 2 < source_x ? -knockback_x : knockback_x;
    vy_ = knockback_y;
    events_.push_back("armourBreak");
}

void Room::advance_hurt() {
    if (move_hero(knockback_vx_)) knockback_vx_ = 0;
    airborne_ = !hero_.grounded;
    if (hero_.grounded) {
        hurt_ = false;
        knockback_vx_ = 0;
        events_.push_back("land");
    }
}

void Room::kill_hero() {
    climbing_ = false;
    death_ticks_ = death_delay;
    knockback_vx_ = vy_ = 0;
    events_.push_back("death");
    // The browser chooses a death line. That random draw also affects future spawns.
    (void)random();
}

void Room::reset_hero() {
    hero_ = spawn_hero_;
    facing_ = 1;
    vy_ = jump_vx_ = cooldown_ = knockback_vx_ = 0;
    hurt_ = climbing_ = false;
    airborne_ = !hero_.grounded;
}

bool Room::advance_death(std::uint8_t actions) {
    if (death_ticks_ == 0 && !game_over_) return false;
    previous_input_ = actions;
    if (game_over_ || --death_ticks_ != 0) return true;
    if (--lives_ <= 0) {
        game_over_ = true;
    } else {
        reset_hero();
        reset_hollows();
        // These excerpts respawn at their start, before any weapon was taken.
        for (auto& pickup : weapon_pickups_) pickup.taken = false;
        active_weapon_ = "spear";
        spare_weapon_ = {};
        projectiles_.clear();
        hit_stop_ = press_latch_ = 0;
    }
    return true;
}
} // namespace ngp
