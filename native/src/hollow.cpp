#include "ngp/room.hpp"

#include <algorithm>
#include <cstdlib>

namespace ngp {
namespace {

constexpr int range = 160 * 256, despawn_range = 240 * 256;
constexpr int first_delay = 30, first_spread = 60, respawn_delay = 120, max_spawns = 3;
constexpr int rise = 40, hidden = 20, speed = 128, points = 100;

bool targetable(const RoomHollow& enemy) {
    return enemy.rise_ticks <= rise - hidden;
}

template<class Body>
bool overlaps(const Body& body, const RoomHollow& enemy, int width, int height) {
    return body.x < enemy.x + RoomHollow::width && enemy.x < body.x + width &&
           body.y < enemy.y + RoomHollow::height && enemy.y < body.y + height;
}

} // namespace

std::uint32_t Room::random() {
    // xorshift32 is the browser replay's generator. Keep all shifts unsigned.
    rng_ ^= rng_ << 13;
    rng_ ^= rng_ >> 17;
    rng_ ^= rng_ << 5;
    return rng_;
}

void Room::reset_hollows() {
    hollows_.clear();
    for (auto& s : spawners_) s = {s.tx, s.ty};
}

void Room::release_hollow(const RoomHollow& enemy) {
    auto& s = spawners_[enemy.spawner];
    s.alive = false;
    s.cooldown = respawn_delay;
}

void Room::update_hollows() {
    auto before = hollows_.size();
    const int hero_centre = hero_.x + RoomHero::width / 2;
    for (std::size_t i = 0; i < spawners_.size(); ++i) {
        auto& s = spawners_[i];
        const int centre = s.tx * tile_size + tile_size / 2;
        if (s.alive || s.spawned >= max_spawns || std::abs(hero_centre - centre) > range) continue;
        if (s.cooldown == 0) s.cooldown = first_delay + static_cast<int>(random() % first_spread);
        if (--s.cooldown > 0) continue;
        int ty = s.ty;
        while (ty < rows() && !supports_feet(s.tx, ty)) ++ty;
        hollows_.push_back({centre - RoomHollow::width / 2, ty * tile_size - RoomHollow::height,
                            hero_centre >= centre ? 1 : -1, rise, i});
        ++s.spawned;
        s.alive = true;
        events_.push_back("enemySpawn");
    }
    // A Hollow starts rising on the tick after its spawn.
    for (std::size_t i = 0; i < before;) {
        auto& h = hollows_[i];
        if (h.rise_ticks > 0) {
            --h.rise_ticks;
        } else {
            bool grounded;
            h.vy = fall_speed(h.vy);
            if (move_body(h.x, h.y, RoomHollow::width, RoomHollow::height,
                          h.direction * speed, h.vy, Floor::tiles, grounded)) h.direction = -h.direction;
        }
        if (h.y > rows() * tile_size || std::abs(h.x + RoomHollow::width / 2 - hero_centre) > despawn_range) {
            release_hollow(h);
            hollows_.erase(hollows_.begin() + static_cast<std::ptrdiff_t>(i));
            --before;
        } else {
            ++i;
        }
    }
}

void Room::resolve_hollow_hits() {
    for (auto p = projectiles_.begin(); p != projectiles_.end();) {
        auto hit = hollows_.end();
        if (!p->stuck) hit = std::find_if(hollows_.begin(), hollows_.end(), [&](const RoomHollow& h) {
            return targetable(h) && overlaps(*p, h, p->body_width(), RoomProjectile::height);
        });
        if (hit == hollows_.end()) {
            ++p;
            continue;
        }
        events_.push_back("enemyHit");
        events_.push_back("enemyDie");
        score_ += points;
        release_hollow(*hit);
        hollows_.erase(hit);
        p = projectiles_.erase(p);
    }
    // Resolve projectile hits before contact between the hero and a surviving Hollow.
    for (const auto& h : hollows_) {
        if (mode() != "play") break;
        if (targetable(h) && overlaps(hero_, h, RoomHero::width, hero_.body_height)) hurt_hero(h.x + RoomHollow::width / 2);
    }
}

} // namespace ngp
