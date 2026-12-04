#include "ngp/room.hpp"
#include "ngp/input.hpp"

#include <algorithm>
#include <cstdlib>
#include <limits>
#include <stdexcept>

namespace ngp {
namespace {

// Fixed-point geometry and tuning follow the browser reference in src/sim.
constexpr int sub = 256;
constexpr int hero_w = RoomHero::width, hero_h = RoomHero::height;
constexpr int spear_w = RoomSpear::width, spear_h = RoomSpear::height;
constexpr int climb_speed = sub, crouch_height = 20 * sub;
constexpr int walk = 320, jump_speed = -1176, gravity = 64, max_fall = 1536;
constexpr int spear_speed = 4 * sub, tip_depth = 4 * sub, chest = 10 * sub, crouched_chest = 6 * sub;
constexpr int stuck_ticks = 120, throw_cooldown = 12, max_spears = 2;
constexpr int throw_range = 192 * sub;

// Leave space for a moving body to extend beyond the map boundary.
constexpr std::size_t max_map_dimension = std::numeric_limits<int>::max() / Room::tile_size - 4;

int tile_index(int value) {
    // The browser floors towards negative infinity at the top and left edges.
    return value / Room::tile_size - (value % Room::tile_size < 0);
}

std::string_view next_line(std::string_view& text) {
    const auto line = text.substr(0, text.find_first_of("\r\n"));
    text.remove_prefix(line.size());
    if (text.starts_with('\r')) text.remove_prefix(1);
    if (text.starts_with('\n')) text.remove_prefix(1);
    return line;
}

} // namespace

Room::Room(std::string_view level, JumpMode jump_mode, std::optional<ReplayStart> start, std::int64_t seed)
    : rng_(static_cast<std::uint32_t>(seed)), jump_mode_(jump_mode) {
    if (!rng_) rng_ = 1;
    while (level.ends_with('\r') || level.ends_with('\n')) level.remove_suffix(1);
    bool grid = false;
    int spawn_col = -1, spawn_row = -1;
    while (!level.empty()) {
        const auto row = next_line(level);
        if (!grid) {
            if (row == "---") grid = true;
            else if (row.find_first_not_of(" \t") != row.npos && row.find(':') == row.npos)
                throw std::invalid_argument("Invalid room header");
            continue;
        }
        if (row.empty() || row.size() > max_map_dimension || rows_.size() >= max_map_dimension ||
            (!rows_.empty() && row.size() != rows_.front().size())) {
            throw std::invalid_argument("Invalid room grid dimensions");
        }
        if (row.find_first_not_of(".#=HPiugnh") != row.npos)
            throw std::invalid_argument("Room contains an unsupported entity or tile");
        const auto player = row.find('P');
        if (player != row.npos && spawn_col < 0) {
            spawn_col = static_cast<int>(player);
            spawn_row = static_cast<int>(rows_.size());
        }
        for (auto col = row.find('h'); col != row.npos; col = row.find('h', col + 1))
            spawners_.push_back({static_cast<int>(col), static_cast<int>(rows_.size())});
        rows_.emplace_back(row);
    }
    if (spawn_col < 0) throw std::invalid_argument("Room has no player start P");
    if (start) {
        lives_ = start->lives;
        spawn_col = start->tx;
        spawn_row = start->ty;
    }
    if (spawn_col < 0 || spawn_col >= static_cast<int>(rows_.front().size()) ||
        spawn_row < 0 || spawn_row >= static_cast<int>(rows_.size()))
        throw std::invalid_argument("Player start is outside the room");
    hero_.x = spawn_col * tile_size + (tile_size - hero_w) / 2;
    hero_.y = (spawn_row + 1) * tile_size - hero_h;
    if (overlaps_solid(hero_.x, hero_.y, hero_w, hero_h))
        throw std::invalid_argument("Player start overlaps a solid tile");
    const int bottom = hero_.y + hero_h;
    hero_.grounded = landing(hero_.x, hero_w, bottom, bottom + 1, Floor::tiles_and_spears).has_value();
    airborne_ = !hero_.grounded;
    spawn_hero_ = hero_;
}

char Room::tile(int column, int row) const {
    if (row < 0 || column < 0 || column >= static_cast<int>(rows_.front().size())) return '#';
    if (row >= static_cast<int>(rows_.size())) return '.';
    return rows_[static_cast<std::size_t>(row)][static_cast<std::size_t>(column)];
}

bool Room::solid_column(int column, int y, int h) const {
    for (int row = tile_index(y); row <= tile_index(y + h - 1); ++row) {
        if (tile(column, row) == '#') return true;
    }
    return false;
}

bool Room::overlaps_solid(int x, int y, int w, int h) const {
    for (int col = tile_index(x); col <= tile_index(x + w - 1); ++col) {
        if (solid_column(col, y, h)) return true;
    }
    return false;
}

bool Room::ladder(int column, int row) const {
    return tile(column, row) == 'H';
}

bool Room::supports_feet(int column, int row) const {
    const auto t = tile(column, row);
    return t == '#' || t == '=' || (t == 'H' && !ladder(column, row - 1));
}

// The first surface crossed by the feet, including the tops of ladders and stuck spears.
std::optional<int> Room::landing(int x, int w, int bottom, int next_bottom, Floor floor) const {
    std::optional<int> top;
    for (int row = tile_index(bottom); row <= tile_index(next_bottom - 1); ++row) {
        const int surface = row * tile_size;
        if (surface < bottom) continue;
        for (int col = tile_index(x); col <= tile_index(x + w - 1); ++col) {
            if (floor == Floor::solids_only ? tile(col, row) == '#' : supports_feet(col, row)) {
                top = surface;
                break;
            }
        }
        if (top) break;
    }
    if (floor != Floor::tiles_and_spears) return top;
    for (const auto& spear : spears_) {
        if (spear.stuck && bottom <= spear.y && spear.y < next_bottom &&
            x < spear.x + spear_w && spear.x < x + w && (!top || spear.y < *top))
            top = spear.y;
    }
    return top;
}

bool Room::move_body(int& x, int& y, int w, int h, int vx, int& vy, Floor floor, bool& grounded) {
    // All supported speeds fit within the browser collision solver's 8-pixel substep.
    const int nx = x + vx;
    const bool hit_wall = vx != 0 && overlaps_solid(nx, y, w, h);
    if (hit_wall)
        x = vx > 0 ? tile_index(nx + w - 1) * tile_size - w : (tile_index(nx) + 1) * tile_size;
    else
        x = nx;

    const int ny = y + vy;
    if (vy < 0 && overlaps_solid(x, ny, w, h)) {
        y = (tile_index(ny) + 1) * tile_size;
        vy = 0;
    } else if (vy > 0) {
        const auto surface = landing(x, w, y + h, ny + h, floor);
        y = surface ? *surface - h : ny;
        if (surface) vy = 0;
    } else {
        y = ny;
    }
    const int bottom = y + h;
    grounded = vy >= 0 && landing(x, w, bottom, bottom + 1, floor).has_value();
    return hit_wall;
}

int Room::fall_speed(int vy) { return std::min(vy + gravity, max_fall); }

bool Room::move_hero(int vx, Floor floor) {
    vy_ = fall_speed(vy_);
    return move_body(hero_.x, hero_.y, hero_w, hero_.body_height, vx, vy_, floor, hero_.grounded);
}

void Room::set_height(int height) {
    hero_.y += hero_.body_height - height;
    hero_.body_height = height;
}

bool Room::stand_up() {
    if (hero_.body_height != hero_h && overlaps_solid(hero_.x, hero_.y + hero_.body_height - hero_h, hero_w, hero_h))
        return false;
    set_height(hero_h);
    return true;
}

bool Room::grab_ladder(bool up, bool down) {
    if (up == down) return false;
    const int col = tile_index(hero_.x + hero_w / 2);
    const int y = hero_.y + (down ? hero_.body_height : hero_.body_height / 2);
    if (!ladder(col, tile_index(y))) return false;
    const int snap_x = col * tile_size + (tile_size - hero_w) / 2;
    if (overlaps_solid(snap_x, hero_.y + hero_.body_height - hero_h, hero_w, hero_h)) return false;
    hero_.x = snap_x;
    set_height(hero_h);
    vy_ = 0;
    climbing_ = true;
    return true;
}

void Room::update_air(int direction) {
    if (direction != 0) facing_ = direction;
    move_hero(jump_mode_ == JumpMode::air ? direction * walk : jump_vx_);
    airborne_ = !hero_.grounded;
    if (hero_.grounded) events_.push_back("land");
}

void Room::update_climb(std::uint8_t actions, int pressed, int direction) {
    if (pressed & action::jump) {
        climbing_ = false;
        jump_vx_ = vy_ = 0;
        update_air(direction);
        return;
    }
    const int col = tile_index(hero_.x + hero_w / 2);
    const int dy = ((actions & action::down) != 0) - ((actions & action::up) != 0);
    vy_ = dy * climb_speed;
    // Ignore the ladder top on descent, but still stop on the floor beneath it.
    const auto floor = ladder(col, tile_index(hero_.y + hero_h)) ? Floor::solids_only : Floor::tiles;
    move_body(hero_.x, hero_.y, hero_w, hero_h, 0, vy_, floor, hero_.grounded);

    if (dy > 0 && hero_.grounded) {
        airborne_ = false;
    } else {
        const int bottom = hero_.y + hero_h;
        for (int row = tile_index(hero_.y + hero_.body_height / 2); row <= tile_index(bottom - 1); ++row) {
            if (ladder(col, row)) return;
        }
        airborne_ = dy >= 0;
        if (dy < 0) {
            hero_.y = (tile_index(bottom - 1) + 1) * tile_size - hero_h;
            hero_.grounded = true;
        }
    }
    climbing_ = false;
    jump_vx_ = vy_ = 0;
}

bool Room::advance_spear(RoomSpear& spear) {
    if (spear.stuck) return --spear.ticks_left > 0;
    spear.x += spear.direction * spear_speed;
    const int first = tile_index(spear.x), last = tile_index(spear.x + spear_w - 1);
    // Check columns from tail to tip, as a throw may originate beside a wall.
    for (int i = 0; i <= last - first; ++i) {
        const int col = spear.direction > 0 ? first + i : last - i;
        if (!solid_column(col, spear.y, spear_h)) continue;
        spear.x = spear.direction > 0 ? col * tile_size + tip_depth - spear_w
                                      : (col + 1) * tile_size - tip_depth;
        spear.stuck = true;
        spear.ticks_left = stuck_ticks;
        break;
    }
    if (spear.x < 0 || spear.x + spear_w > static_cast<int>(rows_.front().size()) * tile_size ||
        spear.y < 0 || spear.y + spear_h > static_cast<int>(rows_.size()) * tile_size) return false;
    if (spear.stuck) {
        events_.push_back("spearStick");
    } else {
        const auto dx = (spear.x + spear_w / 2) - (hero_.x + hero_w / 2);
        const auto dy = (spear.y + spear_h / 2) - (hero_.y + hero_.body_height / 2);
        if (std::abs(dx) > throw_range || std::abs(dy) > throw_range) return false;
    }
    return true;
}

void Room::step(std::uint8_t actions) {
    // Swap has no effect in a room with no spare weapon. The host owns pause.
    const int room_bottom = static_cast<int>(rows_.size()) * tile_size;
    if (!has_encounter() && hero_.y >= room_bottom) throw std::logic_error("Respawn is outside the native room slice");
    ++tick_;
    events_.clear();
    if (hit_stop_ > 0) {
        --hit_stop_;
        press_latch_ |= actions & ~previous_input_;
        previous_input_ = actions;
        return;
    }
    if (advance_death(actions)) return;
    for (auto it = spears_.begin(); it != spears_.end();) {
        if (advance_spear(*it)) ++it;
        else it = spears_.erase(it);
    }

    update_hero(actions);
    if (hero_.y >= room_bottom) {
        if (has_encounter()) kill_hero();
        else events_.push_back("death");
        return;
    }
    if (!has_encounter()) return;
    update_hollows();
    resolve_hollow_hits();
    if (mode() == "play") {
        for (auto event : events_) {
            if (event == "armourBreak") hit_stop_ = 5;
            if (event == "enemyDie") hit_stop_ = std::max(hit_stop_, 3);
        }
    }
}

void Room::update_hero(std::uint8_t actions) {
    const int pressed = (actions & ~previous_input_) | press_latch_;
    press_latch_ = 0;
    previous_input_ = actions;
    if (cooldown_ > 0) --cooldown_;
    if (hero_.invuln > 0) --hero_.invuln;
    const int direction = ((actions & action::right) != 0) - ((actions & action::left) != 0);
    bool crouch = false;
    if (hurt_) {
        advance_hurt();
    } else if (climbing_) {
        update_climb(actions, pressed, direction);
    } else if (airborne_) {
        update_air(direction);
    } else {
        if (direction != 0) facing_ = direction;
        const bool down = (actions & action::down) != 0;
        const bool jump = (pressed & action::jump) != 0;
        if (!jump && grab_ladder(actions & action::up, down)) {
            update_climb(actions, pressed, direction);
        } else {
            int vx = direction * walk;
            Floor floor = Floor::tiles_and_spears;
            if (down || !stand_up()) {
                vx = 0;
                crouch = true;
                set_height(crouch_height);
                if (down && jump && hero_.grounded &&
                    !overlaps_solid(hero_.x, hero_.y + 1, hero_w, hero_.body_height) && stand_up()) {
                    floor = Floor::solids_only;
                    airborne_ = true;
                    crouch = false;
                }
            } else if (jump) {
                vy_ = jump_speed;
                airborne_ = true;
                events_.push_back("jump");
            }
            jump_vx_ = vx;
            move_hero(vx, floor);
            if (!hero_.grounded) {
                stand_up();
                crouch = false;
                airborne_ = true;
            }
        }
    }
    if (!hurt_ && !climbing_ && (pressed & action::throw_weapon) && cooldown_ == 0 &&
        std::count_if(spears_.begin(), spears_.end(), [](const RoomSpear& s) { return !s.stuck; }) < max_spears) {
        const int x = facing_ > 0 ? hero_.x + hero_w : hero_.x - spear_w;
        spears_.push_back({x, hero_.y + (crouch ? crouched_chest : chest), false, facing_, 0});
        cooldown_ = throw_cooldown;
        events_.push_back("throw");
    }
}

} // namespace ngp
