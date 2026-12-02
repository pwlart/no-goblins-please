#include "ngp/replay.hpp"
#include "ngp/room.hpp"

#include <nlohmann/json.hpp>

#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <utility>

namespace {

std::string read_file(const std::filesystem::path& path) {
    std::ifstream file(path, std::ios::binary);
    if (!file) throw std::runtime_error("Could not open " + path.string());
    std::ostringstream data;
    data << file.rdbuf();
    return data.str();
}

void trace_room(const std::filesystem::path& level, const ngp::Replay& replay) {
    if (level.stem() != replay.level) {
        throw std::invalid_argument("Level filename does not match replay level " + replay.level);
    }
    ngp::Room room(read_file(level), replay.jump_mode, replay.start);
    replay.for_each_frame([&](std::uint8_t actions) {
        room.step(actions);
        const auto& hero = room.hero();
        auto spears = nlohmann::json::array();
        for (const auto& spear : room.spears()) {
            spears.push_back({{"x", spear.x}, {"y", spear.y}, {"stuck", spear.stuck}});
        }
        const nlohmann::json frame{
            {"tick", room.tick()}, {"hero", {{"x", hero.x}, {"y", hero.y}, {"grounded", hero.grounded}}},
            {"spears", std::move(spears)}, {"events", room.events()}
        };
        std::cout << frame.dump() << '\n';
    });
}

} // namespace

int main(int argc, char** argv) {
    const bool frames = argc == 3 && std::string_view(argv[1]) == "--frames";
    const bool trace = argc == 4 && std::string_view(argv[1]) == "--trace";
    if (argc != 2 && !frames && !trace) {
        std::cerr << "Usage: ngp-replay [--frames] FILE\n"
                     "       ngp-replay --trace LEVEL_FILE REPLAY_FILE\n";
        return 2;
    }
    try {
        const auto replay = ngp::read_replay(read_file(argv[argc - 1]));
        if (trace) {
            trace_room(argv[2], replay);
        } else if (frames) {
            replay.for_each_frame([](std::uint8_t actions) {
                std::cout << static_cast<unsigned>(actions) << '\n';
            });
        } else {
            std::cout << replay.level << " | " << replay.ticks << " ticks | seed " << replay.seed
                      << " | jump " << (replay.jump_mode == ngp::JumpMode::fixed ? "fixed" : "air");
            if (replay.start) {
                std::cout << " | start (" << replay.start->tx << ", " << replay.start->ty
                          << "), lives " << replay.start->lives;
            }
            std::cout << '\n';
        }
        return std::cout.flush() ? 0 : 1;
    } catch (const std::exception& error) {
        std::cerr << "Replay error: " << error.what() << '\n';
        return 1;
    }
}
