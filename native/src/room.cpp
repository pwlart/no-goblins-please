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
constexpr int tile_size = 16 * sub;
constexpr int hero_w = 12 * sub, hero_h = 32 * sub;
constexpr int spear_w = 16 * sub, spear_h = 3 * sub;
constexpr int walk = 320, jump_speed = -1176, gravity = 64, max_fall = 1536;
constexpr int spear_speed = 4 * sub, tip_depth = 4 * sub, chest = 10 * sub;
constexpr int stuck_ticks = 120, throw_cooldown = 12, max_spears = 2;
constexpr int throw_range = 192 * sub;

// Leave space for a moving body to extend beyond the map boundary.
constexpr std::size_t max_map_dimension = std::numeric_limits<int>::max() / tile_size - 4;

int tile_index(int value) {
    // The browser floors towards negative infinity at the top and left edges.
    return value / tile_size - (value % tile_size < 0);
}

std::string_view next_line(std::string_view& text) {
    const auto line = text.substr(0, text.find_first_of("\r\n"));
    text.remove_prefix(line.size());
    if (text.starts_with('\r')) text.remove_prefix(1);
    if (text.starts_with('\n')) text.remove_prefix(1);
    return line;
}

} // namespace

Room::Room(std::string_view level, JumpMode jump_mode, std::optional<ReplayStart> start)
    : jump_mode_(jump_mode) {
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
        if (row.find_first_not_of(".#=HPiugn") != row.npos)
            throw std::invalid_argument("Room contains an unsupported entity or tile");
        const auto player = row.find('P');
        if (player != row.npos && spawn_col < 0) {
            spawn_col = static_cast<int>(player);
            spawn_row = static_cast<int>(rows_.size());
        }
        rows_.emplace_back(row);
    }
    if (spawn_col < 0) throw std::invalid_argument("Room has no player start P");
    if (start) {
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
    hero_.grounded = landing(bottom, bottom + 1).has_value();
    airborne_ = !hero_.grounded;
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

// The first surface crossed by the feet, including the tops of ladders and stuck spears.
std::optional<int> Room::landing(int bottom, int next_bottom) const {
    std::optional<int> top;
    for (int row = tile_index(bottom); row <= tile_index(next_bottom - 1); ++row) {
        const int surface = row * tile_size;
        if (surface < bottom) continue;
        for (int col = tile_index(hero_.x); col <= tile_index(hero_.x + hero_w - 1); ++col) {
            const auto t = tile(col, row);
            if (t == '#' || t == '=' || (t == 'H' && tile(col, row - 1) != 'H')) {
                top = surface;
                break;
            }
        }
        if (top) break;
    }
    for (const auto& spear : spears_) {
        if (spear.stuck && bottom <= spear.y && spear.y < next_bottom &&
            hero_.x < spear.x + spear_w && spear.x < hero_.x + hero_w && (!top || spear.y < *top))
            top = spear.y;
    }
    return top;
}

void Room::move_hero(int vx) {
    // All supported speeds fit within the browser collision solver's 8-pixel substep.
    const int nx = hero_.x + vx;
    if (vx > 0 && overlaps_solid(nx, hero_.y, hero_w, hero_h))
        hero_.x = tile_index(nx + hero_w - 1) * tile_size - hero_w;
    else if (vx < 0 && overlaps_solid(nx, hero_.y, hero_w, hero_h))
        hero_.x = (tile_index(nx) + 1) * tile_size;
    else
        hero_.x = nx;

    vy_ = std::min(vy_ + gravity, max_fall);
    const int ny = hero_.y + vy_;
    if (vy_ < 0 && overlaps_solid(hero_.x, ny, hero_w, hero_h)) {
        hero_.y = (tile_index(ny) + 1) * tile_size;
        vy_ = 0;
    } else if (vy_ > 0) {
        const auto surface = landing(hero_.y + hero_h, ny + hero_h);
        hero_.y = surface ? *surface - hero_h : ny;
        if (surface) vy_ = 0;
    } else {
        hero_.y = ny;
    }
    const int bottom = hero_.y + hero_h;
    hero_.grounded = vy_ >= 0 && landing(bottom, bottom + 1).has_value();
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
        const auto dy = (spear.y + spear_h / 2) - (hero_.y + hero_h / 2);
        if (std::abs(dx) > throw_range || std::abs(dy) > throw_range) return false;
    }
    return true;
}

void Room::step(std::uint8_t actions) {
    // Swap has no effect in a room with no spare weapon. The host owns pause.
    if (actions & (action::up | action::down))
        throw std::invalid_argument("Room supports horizontal movement, jump and throw");
    const int room_bottom = static_cast<int>(rows_.size()) * tile_size;
    if (hero_.y >= room_bottom) throw std::logic_error("Respawn is outside the native room slice");
    ++tick_;
    events_.clear();
    for (auto it = spears_.begin(); it != spears_.end();) {
        if (advance_spear(*it)) ++it;
        else it = spears_.erase(it);
    }

    const int pressed = actions & ~previous_input_;
    previous_input_ = actions;
    if (cooldown_ > 0) --cooldown_;
    const int direction = ((actions & action::right) != 0) - ((actions & action::left) != 0);
    if (direction != 0) facing_ = direction;
    // A fixed jump keeps its horizontal speed while the hero turns to throw.
    const int vx = (!airborne_ || jump_mode_ == JumpMode::air) ? direction * walk : jump_vx_;
    const bool take_off = !airborne_ && (pressed & action::jump);
    if (!airborne_) jump_vx_ = vx;
    if (take_off) {
        vy_ = jump_speed;
        events_.push_back("jump");
    }
    move_hero(vx);
    if (airborne_ && hero_.grounded) events_.push_back("land");
    airborne_ = take_off || !hero_.grounded;
    if ((pressed & action::throw_weapon) && cooldown_ == 0 &&
        std::count_if(spears_.begin(), spears_.end(), [](const RoomSpear& s) { return !s.stuck; }) < max_spears) {
        const int x = facing_ > 0 ? hero_.x + hero_w : hero_.x - spear_w;
        spears_.push_back({x, hero_.y + chest, false, facing_, 0});
        cooldown_ = throw_cooldown;
        events_.push_back("throw");
    }
    if (hero_.y >= room_bottom) events_.push_back("death");
}

} // namespace ngp
