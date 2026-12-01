#include "ngp/replay.hpp"

#include <exception>
#include <fstream>
#include <iostream>
#include <sstream>

int main(int argc, char** argv) {
    const bool frames = argc == 3 && std::string_view(argv[1]) == "--frames";
    if (argc != 2 && !frames) {
        std::cerr << "Usage: ngp-replay [--frames] FILE\n";
        return 2;
    }
    try {
        std::ifstream file(argv[argc - 1], std::ios::binary);
        if (!file) {
            std::cerr << "Could not open the replay file\n";
            return 1;
        }
        std::ostringstream data;
        data << file.rdbuf();
        const auto replay = ngp::read_replay(data.str());
        if (frames) {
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
