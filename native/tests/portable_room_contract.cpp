// Exercise the shared API without a renderer, replay file or input device.
#include "ngp/room.hpp"
#include <algorithm>
#include <cstdio>
#include <stdexcept>
#include <string>

namespace {
constexpr int right = 2, jump = 16, fire = 32;

void require(bool ok, const char* message) {
    if (!ok) throw std::runtime_error(message);
}

// Flat floor. The nearest wall is either four tiles away or beyond throw range.
std::string corridor(bool close_wall) {
    std::string air(40, '.');
    air.front() = air.back() = '#';
    if (close_wall) air[6] = '#';
    std::string spawn = air;
    spawn[2] = 'P';
    return "---\n" + air + "\n" + air + "\n" + air + "\n" + spawn + "\n" + std::string(40, '#');
}

void combined_press() {
    ngp::Room room(corridor(false), ngp::JumpMode::fixed);
    const auto start = room.hero();
    room.step(right | jump | fire);
    require(room.hero().x > start.x && room.hero().y < start.y && !room.hero().grounded,
            "holding right on take-off must move the hero forwards and upwards");
    require(room.events().size() == 2 && room.events()[0] == "jump" && room.events()[1] == "throw",
            "take-off with throw must emit both events in order on one tick");
    for (int i = 0; i < 80; ++i) {
        room.step(right | jump | fire);
        for (auto event : room.events())
            require(event != "jump" && event != "throw", "holding through landing must not retrigger");
    }
}

void stuck_spears_free_a_slot() {
    ngp::Room room(corridor(true), ngp::JumpMode::fixed);
    for (int i = 0; i < 3; ++i) {
        room.step(fire);
        require(std::find(room.events().begin(), room.events().end(), "throw") != room.events().end(),
                "a stuck spear must leave room for the next throw");
        for (int j = 0; j < 12; ++j) room.step(0);
    }
    require(room.spears().size() == 3 && std::all_of(room.spears().begin(), room.spears().end(),
            [](const auto& spear) { return spear.stuck; }), "all three landed spears remain platforms");
}

void missed_spear_expires_at_range() {
    ngp::Room room(corridor(false), ngp::JumpMode::fixed);
    room.step(fire);
    for (int i = 0; i < 44; ++i) room.step(0);
    require(room.spears().size() == 1 && !room.spears()[0].stuck, "keep a flying spear at 190 pixels");
    room.step(0);
    require(room.spears().empty(), "retire a flying spear once its centre passes 192 pixels");
}
}

int main() {
    try {
        combined_press();
        stuck_spears_free_a_slot();
        missed_spear_expires_at_range();
    } catch (const std::exception& e) {
        std::fprintf(stderr, "%s\n", e.what());
        return 1;
    }
}
