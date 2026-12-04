// Drive the public recorder with synthetic state. The Python contract checks both files.
#include "ngp/playtest_log.hpp"
#include "ngp/room.hpp"
#include <iostream>

int main(int argc, char** argv) {
    if (argc != 3) return 2;
    try {
        // Two separate floors keep the player out of contact with the crowd above.
        constexpr auto crowded = "---\n############\n#hhhhhhhhhh#\n#hhhhhhhhhh#\n"
            "#hhhhhhhhhh#\n#hhhhhhhhhh#\n#hhhhhhhhhh#\n############\n#..........#\n"
            "#..........#\n#.....P....#\n############";
        ngp::Room room(crowded, ngp::JumpMode::fixed);
        {
            ngp::PlaytestLog log(argv[2], "synthetic");
            log.run("gate-ladder", ngp::ReplayStart{32, 9, 3});
            // Only mapped controls and quantised stick directions may enter a log.
            log.input(0, "keyboard", "typed-private-example", 1);
            log.input(0, "gamepad", "device-private-example", 1);
            log.input(0, "gamepad", "left-y", 16384);
            log.control(0, "private-example");
            log.input(0, "gamepad", "left-y", -1);
            log.control(0, "pause");
            log.run("test-room");
            for (int i = 0; i < 90; ++i) {
                room.step(0);
                log.frame(room, 0);
            }
            if (room.hollows().size() != 50 || !log.finish()) return 1;
        }
        // A one-slot producer queue in front of deliberately expensive crowd snapshots.
        ngp::PlaytestLog log(argv[1], "synthetic", 1);
        log.run("crowd");
        for (int i = 0; i < 16384; ++i) {
            room.step(0);
            log.frame(room, 0);
        }
        return log.finish() ? 0 : 1;
    } catch (const std::exception& e) {
        std::cerr << e.what() << '\n';
        return 1;
    }
}
