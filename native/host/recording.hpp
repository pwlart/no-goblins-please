#pragma once

#include <SDL3/SDL.h>
#include "ngp/room.hpp"
#ifdef __EMSCRIPTEN__
#include "../web/playtest_capture.hpp"
#else
#include "ngp/playtest_log.hpp"
#include <array>
#include <memory>
#include <utility>
#endif

namespace ngp::host {

// The host supplies only recognised game controls. No SDL text input, raw
// device identifiers or OS-wide keyboard events are part of the recording.
struct Recording {
#ifdef __EMSCRIPTEN__
    web::Capture capture;
    RoomObserver* observer() { return capture.active() ? &capture : nullptr; }
    void run(std::string_view, std::optional<ReplayStart>) { capture.stop(); }
    void key(std::uint64_t, SDL_Scancode, bool) {}
    void button(std::uint64_t, unsigned, bool) {}
    void axis(std::uint64_t, unsigned, int) {}
    void control(std::uint64_t, std::string_view) {}
#else
    std::unique_ptr<PlaytestLog> log;
    RoomObserver* observer() { return log.get(); }
    void run(std::string_view level, std::optional<ReplayStart> start) {
        if (log) log->run(level, start);
    }
    void control(std::uint64_t tick, std::string_view event) {
        if (!log) return;
        log->control(tick, event);
        if (event == "controller-disconnected") { buttons.fill(false); axes.fill(0); }
        if (event == "focus-lost" || event == "background" || event == "pause") {
            keys.fill(false); buttons.fill(false); axes.fill(0);
        }
    }
    void key(std::uint64_t tick, SDL_Scancode code, bool down) {
        if (!log || code < 0 || code >= SDL_SCANCODE_COUNT || keys[code] == down) return;
        using Pair = std::pair<SDL_Scancode, std::string_view>;
        static constexpr Pair bindings[] = {
            {SDL_SCANCODE_LEFT,"left"}, {SDL_SCANCODE_RIGHT,"right"}, {SDL_SCANCODE_UP,"up"},
            {SDL_SCANCODE_DOWN,"down"}, {SDL_SCANCODE_A,"a"}, {SDL_SCANCODE_D,"d"},
            {SDL_SCANCODE_W,"w"}, {SDL_SCANCODE_S,"s"}, {SDL_SCANCODE_SPACE,"space"},
            {SDL_SCANCODE_Z,"z"}, {SDL_SCANCODE_J,"j"}, {SDL_SCANCODE_X,"x"}, {SDL_SCANCODE_C,"c"},
            {SDL_SCANCODE_K,"k"}, {SDL_SCANCODE_R,"r"}, {SDL_SCANCODE_P,"p"}, {SDL_SCANCODE_ESCAPE,"escape"},
            {SDL_SCANCODE_T,"t"}, {SDL_SCANCODE_L,"l"}, {SDL_SCANCODE_1,"1"}, {SDL_SCANCODE_2,"2"},
            {SDL_SCANCODE_3,"3"}, {SDL_SCANCODE_4,"4"}, {SDL_SCANCODE_5,"5"}, {SDL_SCANCODE_6,"6"}
        };
        for (auto [id, name] : bindings) if (code == id) {
            keys[code] = down; log->input(tick, "keyboard", name, down); return;
        }
    }
    void button(std::uint64_t tick, unsigned code, bool down) {
        if (!log || code >= buttons.size() || buttons[code] == down) return;
        using Pair = std::pair<unsigned, std::string_view>;
        static constexpr Pair bindings[] = {
            {SDL_GAMEPAD_BUTTON_DPAD_LEFT,"dpad-left"}, {SDL_GAMEPAD_BUTTON_DPAD_RIGHT,"dpad-right"},
            {SDL_GAMEPAD_BUTTON_DPAD_UP,"dpad-up"}, {SDL_GAMEPAD_BUTTON_DPAD_DOWN,"dpad-down"},
            {SDL_GAMEPAD_BUTTON_SOUTH,"south"}, {SDL_GAMEPAD_BUTTON_NORTH,"north"},
            {SDL_GAMEPAD_BUTTON_EAST,"east"}, {SDL_GAMEPAD_BUTTON_WEST,"west"},
            {SDL_GAMEPAD_BUTTON_START,"start"}, {SDL_GAMEPAD_BUTTON_BACK,"back"},
            {SDL_GAMEPAD_BUTTON_LEFT_SHOULDER,"left-shoulder"}, {SDL_GAMEPAD_BUTTON_RIGHT_SHOULDER,"right-shoulder"}
        };
        for (auto [id, name] : bindings) if (code == id) {
            buttons[code] = down; log->input(tick, "gamepad", name, down); return;
        }
    }
    void axis(std::uint64_t tick, unsigned code, int value) {
        if (!log || (code != SDL_GAMEPAD_AXIS_LEFTX && code != SDL_GAMEPAD_AXIS_LEFTY)) return;
        const auto i = code == SDL_GAMEPAD_AXIS_LEFTX ? 0 : 1;
        const int direction = (value >= 16384) - (value <= -16384);
        if (std::exchange(axes[i], direction) != direction)
            log->input(tick, "gamepad", i == 0 ? "left-x" : "left-y", direction);
    }
private:
    std::array<bool, SDL_SCANCODE_COUNT> keys{};
    std::array<bool, SDL_GAMEPAD_BUTTON_COUNT> buttons{};
    std::array<int, 2> axes{};
#endif
};
}
