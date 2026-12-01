#include "ngp/replay.hpp"

#include <cmath>
#include <limits>
#include <stdexcept>

#include <nlohmann/json.hpp>

namespace ngp {
namespace {

using Json = nlohmann::json;
constexpr std::int64_t max_safe_integer = (std::int64_t{1} << 53) - 1;
constexpr int all_action_bits = 0x7f; // Left, right, up, down, jump, throw and pause.

std::int64_t integer(const Json& value, std::string_view field, std::int64_t low, std::int64_t high) {
    if (value.is_number()) {
        const auto n = value.get<double>();
        if (n >= static_cast<double>(low) && n <= static_cast<double>(high) && std::trunc(n) == n) {
            return static_cast<std::int64_t>(n);
        }
    }
    throw std::invalid_argument(std::string(field) + " must be an integer in range");
}

std::int32_t start_field(const Json& start, const char* name) {
    using Range = std::numeric_limits<std::int32_t>;
    return static_cast<std::int32_t>(integer(start.at(name), name, Range::min(), Range::max()));
}

JumpMode read_jump_mode(const Json& options) {
    const auto& mode = options.at("jumpMode");
    if (mode == "fixed") return JumpMode::fixed;
    if (mode == "air") return JumpMode::air;
    throw std::invalid_argument("options.jumpMode must be fixed or air");
}

} // namespace

Replay read_replay(std::string_view document) {
    const auto root = Json::parse(document);
    if (root.at("version") != 1) throw std::invalid_argument("unsupported replay version");
    Replay replay{};
    replay.level = root.at("level").get<std::string>();
    replay.seed = integer(root.at("seed"), "seed", -max_safe_integer, max_safe_integer);
    replay.jump_mode = read_jump_mode(root.at("options"));
    if (root.contains("start")) {
        const auto& start = root.at("start");
        replay.start = ReplayStart{start_field(start, "tx"), start_field(start, "ty"), start_field(start, "lives")};
    }

    const auto& inputs = root.at("inputs");
    if (!inputs.is_array()) throw std::invalid_argument("inputs must be an array");
    replay.inputs.reserve(inputs.size());
    for (const auto& pair : inputs) {
        if (!pair.is_array() || pair.size() != 2) throw std::invalid_argument("expected [actions, count]");
        const auto actions = integer(pair[0], "actions", 0, all_action_bits);
        const auto count = integer(pair[1], "count", 1, max_safe_integer);
        if (replay.ticks > static_cast<std::uint64_t>(max_safe_integer - count)) {
            throw std::invalid_argument("replay exceeds the exact tick range");
        }
        replay.inputs.push_back({static_cast<std::uint8_t>(actions), static_cast<std::uint64_t>(count)});
        replay.ticks += static_cast<std::uint64_t>(count);
    }
    return replay;
}

} // namespace ngp
