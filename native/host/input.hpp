#pragma once

#include <SDL3/SDL.h>
#include "ngp/input.hpp"

#include <array>
#include <cstdint>

namespace ngp::host {

// Multiple bindings may hold the same action. A quick jump, throw or swap survives
// key-up until the next tick, even when a frame runs without a simulation step.
class Input {
    std::array<bool, SDL_SCANCODE_COUNT> keys_{};
    std::array<bool, SDL_GAMEPAD_BUTTON_COUNT> buttons_{};
    int stick_x_ = 0, stick_y_ = 0;
    std::uint8_t key_presses_ = 0, pad_presses_ = 0;

    static constexpr std::uint8_t key_action(SDL_Scancode code) {
        switch (code) {
        case SDL_SCANCODE_LEFT: case SDL_SCANCODE_A: return action::left;
        case SDL_SCANCODE_RIGHT: case SDL_SCANCODE_D: return action::right;
        case SDL_SCANCODE_UP: case SDL_SCANCODE_W: return action::up;
        case SDL_SCANCODE_DOWN: case SDL_SCANCODE_S: return action::down;
        case SDL_SCANCODE_SPACE: case SDL_SCANCODE_Z: return action::jump;
        case SDL_SCANCODE_J: case SDL_SCANCODE_X: return action::throw_weapon;
        case SDL_SCANCODE_K: return action::swap;
        case SDL_SCANCODE_C: return action::jump | action::throw_weapon;
        default: return 0;
        }
    }
    static constexpr std::uint8_t pad_action(int button) {
        switch (button) {
        case SDL_GAMEPAD_BUTTON_DPAD_LEFT: return action::left;
        case SDL_GAMEPAD_BUTTON_DPAD_RIGHT: return action::right;
        case SDL_GAMEPAD_BUTTON_DPAD_UP: return action::up;
        case SDL_GAMEPAD_BUTTON_DPAD_DOWN: return action::down;
        case SDL_GAMEPAD_BUTTON_NORTH: return action::swap;
        case SDL_GAMEPAD_BUTTON_SOUTH: return action::jump;
        case SDL_GAMEPAD_BUTTON_EAST: case SDL_GAMEPAD_BUTTON_WEST: return action::throw_weapon;
        default: return 0;
        }
    }
public:
    void key(SDL_Scancode code, bool down) {
        const auto mask = key_action(code);
        if (!mask || keys_[code] == down) return;
        keys_[code] = down;
        if (down) key_presses_ |= mask & (action::jump | action::throw_weapon | action::swap);
    }
    void button(int button, bool down) {
        const auto mask = pad_action(button);
        if (!mask || buttons_[button] == down) return;
        buttons_[button] = down;
        if (down) pad_presses_ |= mask & (action::jump | action::throw_weapon | action::swap);
    }
    void axis(Uint8 which, int value) {
        if (which == SDL_GAMEPAD_AXIS_LEFTX) stick_x_ = value;
        if (which == SDL_GAMEPAD_AXIS_LEFTY) stick_y_ = value;
    }
    void clear_pad() { buttons_.fill(false); pad_presses_ = 0; stick_x_ = stick_y_ = 0; }
    void clear() { keys_.fill(false); key_presses_ = 0; clear_pad(); }

    std::uint8_t sample() {
        std::uint8_t out = key_presses_ | pad_presses_;
        key_presses_ = pad_presses_ = 0;
        for (auto k : {SDL_SCANCODE_LEFT, SDL_SCANCODE_A, SDL_SCANCODE_RIGHT, SDL_SCANCODE_D,
                SDL_SCANCODE_UP, SDL_SCANCODE_W, SDL_SCANCODE_DOWN, SDL_SCANCODE_S,
                SDL_SCANCODE_SPACE, SDL_SCANCODE_Z, SDL_SCANCODE_J, SDL_SCANCODE_X, SDL_SCANCODE_K, SDL_SCANCODE_C}) {
            if (keys_[k]) out |= key_action(k);
        }
        for (auto b : {SDL_GAMEPAD_BUTTON_DPAD_LEFT, SDL_GAMEPAD_BUTTON_DPAD_RIGHT, SDL_GAMEPAD_BUTTON_DPAD_UP,
                SDL_GAMEPAD_BUTTON_DPAD_DOWN, SDL_GAMEPAD_BUTTON_SOUTH,
                SDL_GAMEPAD_BUTTON_EAST, SDL_GAMEPAD_BUTTON_WEST, SDL_GAMEPAD_BUTTON_NORTH}) {
            if (buttons_[b]) out |= pad_action(b);
        }
        // The browser's standard pad starts moving at half travel.
        constexpr int dead_zone = 16384;
        if (stick_x_ <= -dead_zone) out |= action::left;
        if (stick_x_ >= dead_zone) out |= action::right;
        if (stick_y_ <= -dead_zone) out |= action::up;
        if (stick_y_ >= dead_zone) out |= action::down;
        return out;
    }
};
}
