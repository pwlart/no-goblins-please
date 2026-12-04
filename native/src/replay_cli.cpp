#include "ngp/replay.hpp"
#include "ngp/room.hpp"

#include <CLI/CLI.hpp>
#include <nlohmann/json.hpp>
#include <spdlog/pattern_formatter.h>
#include <spdlog/spdlog.h>
#include <spdlog/sinks/ostream_sink.h>
#include <spdlog/sinks/stdout_color_sinks.h>

#include <filesystem>
#include <fstream>
#include <iostream>
#include <memory>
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

void trace_room(const std::filesystem::path& level, const ngp::Replay& replay, spdlog::logger& result) {
    if (level.stem() != replay.level) {
        throw std::invalid_argument("Level filename does not match replay level " + replay.level);
    }
    ngp::Room room(read_file(level), replay.jump_mode, replay.start, replay.seed);
    replay.for_each_frame([&](std::uint8_t actions) {
        const auto next_tick = room.tick() + 1;
        try {
            room.step(actions);
        } catch (const std::exception& error) {
            throw std::runtime_error(spdlog::fmt_lib::format("{} | tick {} | {}", replay.level, next_tick, error.what()));
        }
        const auto& hero = room.hero();
        auto spears = nlohmann::json::array();
        for (const auto& shot : room.projectiles()) {
            nlohmann::json projectile{{"x", shot.x}, {"y", shot.y}, {"stuck", shot.stuck}};
            if (shot.knife) projectile["kind"] = "knives";
            spears.push_back(std::move(projectile));
        }
        nlohmann::json frame{
            {"tick", room.tick()}, {"hero", {{"x", hero.x}, {"y", hero.y}, {"grounded", hero.grounded}}},
            {"spears", std::move(spears)}, {"events", room.events()}
        };
        if (!room.weapon_pickups().empty()) {
            auto pickups = nlohmann::json::array();
            for (const auto& pickup : room.weapon_pickups())
                pickups.push_back({{"x",pickup.x},{"y",pickup.y},{"taken",pickup.taken}});
            frame["inventory"] = {{"active",room.active_weapon()},
                                  {"spare",room.spare_weapon().empty() ? nlohmann::json(nullptr) : nlohmann::json(room.spare_weapon())},
                                  {"pickups",std::move(pickups)}};
        }
        if (room.climbing()) frame["hero"]["climbing"] = true;
        if (hero.body_height != ngp::RoomHero::height) frame["hero"]["height"] = hero.body_height;
        if (room.has_encounter()) {
            auto enemies = nlohmann::json::array();
            for (const auto& hollow : room.hollows()) {
                enemies.push_back({{"x", hollow.x}, {"y", hollow.y}, {"dir", hollow.direction},
                                   {"riseTicks", hollow.rise_ticks}, {"spawner", hollow.spawner}});
            }
            frame["encounter"] = {{"enemies", std::move(enemies)}, {"score", room.score()},
                                  {"lives", room.lives()}, {"armour", hero.armour}, {"hitStop", room.hit_stop()}};
        }
        result.info("{}", frame.dump());
    });
}

int run(int argc, char** argv, spdlog::logger& result, spdlog::logger& log) {
    CLI::App app{"Inspect a recorded game or trace a C++ playtest room.", "ngp-replay"};
    std::string recording, level;
    bool frames = false, verbose = false;
    app.add_option("REPLAY", recording, "Replay JSON file")->required();
    auto* trace = app.add_option("--trace", level, "Print one JSON object per simulation tick")->type_name("LEVEL");
    app.add_flag("--frames", frames, "Print one decimal action mask per tick")->excludes(trace);
    app.add_flag("-v,--verbose", verbose, "Write replay details to standard error");
    try {
        app.parse(argc, argv);
    } catch (const CLI::CallForHelp&) {
        auto help = app.help();
        if (help.ends_with('\n')) help.pop_back();
        result.info("{}", help);
        return 0;
    } catch (const CLI::ParseError& error) {
        log.error("{} (see --help)", error.what());
        return 2;
    }

    const auto replay = ngp::read_replay(read_file(recording));
    if (verbose) log.info("Loaded {} | {} ticks | seed {}", replay.level, replay.ticks, replay.seed);
    if (*trace) {
        trace_room(level, replay, result);
    } else if (frames) {
        replay.for_each_frame([&](std::uint8_t actions) { result.info("{}", actions); });
    } else {
        auto summary = spdlog::fmt_lib::format("{} | {} ticks | seed {} | jump {}", replay.level, replay.ticks,
                                               replay.seed, replay.jump_mode == ngp::JumpMode::fixed ? "fixed" : "air");
        if (replay.start) {
            summary += spdlog::fmt_lib::format(" | start ({}, {}), lives {}", replay.start->tx,
                                               replay.start->ty, replay.start->lives);
        }
        result.info("{}", summary);
    }
    return 0;
}

} // namespace

int main(int argc, char** argv) {
    auto log = spdlog::stderr_color_st("ngp-replay");
    log->set_pattern("[%n] [%^%l%$] %v");
    spdlog::logger result("result", std::make_shared<spdlog::sinks::ostream_sink_st>(std::cout));
    // Let the text stream translate one newline on Windows and buffer long traces.
    result.set_formatter(std::make_unique<spdlog::pattern_formatter>("%v", spdlog::pattern_time_type::local, "\n"));
    try {
        const int status = run(argc, argv, result, *log);
        if (!std::cout.flush()) throw std::runtime_error("Could not write replay output");
        return status;
    } catch (const std::exception& error) {
        log->error("{}", error.what());
        return 1;
    }
}
