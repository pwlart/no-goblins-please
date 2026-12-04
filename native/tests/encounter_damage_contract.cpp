// Fixed results from browser 1.1 at seed 1. Two lives let the same contact test
// check the initial spawn, a respawn with advanced RNG, and game over.
#include "ngp/input.hpp"
#include "ngp/room.hpp"
#include <iostream>
#include <limits>
#include <stdexcept>

namespace {
void require(bool condition, const char* message) {
    if (!condition) throw std::runtime_error(message);
}
constexpr auto level =
    "name: Contact contract\n---\n########\n#......#\n#......#\n#......#\n#.Ph...#\n########\n########";
} // namespace

int main() {
    try {
        ngp::Room room(level, ngp::JumpMode::fixed, ngp::ReplayStart{3, 4, 2});
        const int x = room.hero().x, y = room.hero().y;
        for (int tick = 1; tick <= 510; ++tick) {
            // Held from death through the respawn. It must not be a new jump.
            const auto held = (tick >= 155 && tick <= 245) ? ngp::action::jump : 0;
            room.step(held);
            const auto& events = room.events();
            const auto& hero = room.hero();
            if (tick == 59 || tick == 315) {
                require(events == std::vector<std::string_view>{"hit", "armourBreak"}, "first contact must break armour");
                require(hero.armour == 0 && hero.invuln == 90 && !hero.grounded, "armour break must start invulnerability");
            }
            if (tick >= 60 && tick <= 64)
                require(events.empty() && hero.x == x && hero.y == y && hero.invuln == 90, "armour hit-stop must freeze five ticks");
            if (tick == 65)
                require(hero.x == x + 384 && hero.y == y - 576 && hero.invuln == 89, "equal centres must knock the hero right");
            if (tick == 83 || tick == 339)
                require(events == std::vector<std::string_view>{"land"} && hero.grounded, "hurt hero must land once");
            if (tick == 154 || tick == 410)
                require(events == std::vector<std::string_view>{"hit", "death"} && room.mode() == "dying", "unarmoured hit must begin death");
            if (tick == 243)
                require(room.lives() == 2 && room.mode() == "dying", "life was spent before the 90-tick death delay");
            if (tick == 244 || tick == 245) {
                require(room.mode() == "play" && room.lives() == 1 && hero.armour == 1, "respawn must restore armour");
                require(events.empty() && hero.x == x && hero.y == y && hero.grounded, "held jump must not fire on respawn");
            }
            if (tick == 295)
                require(events == std::vector<std::string_view>{"enemySpawn"}, "respawn must restore spawner but retain advanced RNG");
            if (tick >= 500)
                require(room.lives() == 0 && room.mode() == "gameover" && events.empty(), "last life must end the encounter");
        }
        constexpr auto pit_level = "---\n###########\n#.........#\n#.........#\n#.........#\n#.Ph......#\n######....#\n######....#";
        ngp::Room pit(pit_level, ngp::JumpMode::fixed);
        const auto start = pit.hero();
        for (int tick = 1; tick <= 241; ++tick) {
            // Defeat a Hollow, lodge the next spear in the wall and walk off the edge.
            const auto actions = (tick == 59 || tick == 79 ? ngp::action::throw_weapon : 0) |
                                 (tick >= 80 && tick <= 200 ? ngp::action::right : 0);
            pit.step(actions);
            if (tick == 151)
                require(pit.events() == std::vector<std::string_view>{"death"} && pit.hero().armour == 1 &&
                        pit.spears().size() == 1 && pit.spears().front().stuck, "a pit kills through armour");
        }
        require(pit.mode() == "play" && pit.lives() == 2 && pit.score() == 100 && pit.spears().empty() &&
                pit.hero().x == start.x && pit.hero().y == start.y, "respawn must keep earned score and remove lodged spears");

        // Replay v1 accepts the full signed 32-bit range. Spending the final life must stay defined.
        constexpr auto minimum = std::numeric_limits<std::int32_t>::min();
        ngp::Room exhausted(level, ngp::JumpMode::fixed, ngp::ReplayStart{3, 4, minimum});
        for (int tick = 0; tick < 244; ++tick) exhausted.step(0);
        require(exhausted.mode() == "gameover" && exhausted.lives() == std::int64_t{minimum} - 1,
                "spending the minimum permitted starting lives must match the browser");
    } catch (const std::exception& e) {
        std::cerr << e.what() << '\n';
        return 1;
    }
}
