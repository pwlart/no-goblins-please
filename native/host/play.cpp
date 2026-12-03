#define SDL_MAIN_USE_CALLBACKS 1
#include <SDL3/SDL.h>
#include <SDL3/SDL_main.h>
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#endif

#include "input.hpp"
#include "render.hpp"
#include "room_level.hpp"
#include "room_build.hpp"
#include <algorithm>
#include <exception>
#include <memory>
#include <string_view>

namespace {

struct Player {
    ngp::Room room{room_level, ngp::JumpMode::fixed};
    ngp::host::Input input;
    SDL_Window* window = nullptr;
    SDL_Renderer* renderer = nullptr;
    SDL_Gamepad* pad = nullptr;
    SDL_JoystickID pad_id = 0;
    bool window_focus = true, canvas_focus = true, background = false;
    bool paused = false, neutral = false, smoke = false;
    unsigned smoke_frames = 0;
    Uint64 last = 0, credit = 0;
    int last_jump = -1, last_throw = -1, last_stick = -1, last_land = -1;

    ~Player() {
        if (pad) SDL_CloseGamepad(pad);
        SDL_DestroyRenderer(renderer);
        SDL_DestroyWindow(window);
    }
    void clock_reset() { last = SDL_GetTicksNS(); credit = 0; }
    void restart() {
        room = ngp::Room(room_level, ngp::JumpMode::fixed);
        input.clear(); paused = false; neutral = false;
        last_jump = last_throw = last_stick = last_land = -1;
        clock_reset();
    }
    bool focused() const { return window_focus && canvas_focus && !background; }
    void set_focus_flag(bool& flag, bool value) {
        const bool was_focused = focused();
        flag = value;
        if (was_focused != focused()) { input.clear(); neutral = true; clock_reset(); }
    }
    void toggle_pause() {
        paused = !paused; input.clear(); neutral = true; clock_reset();
    }
    void find_pad() {
        if (pad) return;
        int n = 0;
        auto* ids = SDL_GetGamepads(&n);
        for (int i = 0; i < n && !pad; ++i) {
            pad = SDL_OpenGamepad(ids[i]);
            if (pad) pad_id = ids[i];
        }
        SDL_free(ids);
    }
    void event(const SDL_Event& ev) {
        switch (ev.type) {
        case SDL_EVENT_WINDOW_FOCUS_LOST: case SDL_EVENT_WINDOW_FOCUS_GAINED:
            set_focus_flag(window_focus, ev.type == SDL_EVENT_WINDOW_FOCUS_GAINED); break;
        case SDL_EVENT_WILL_ENTER_BACKGROUND: case SDL_EVENT_DID_ENTER_FOREGROUND:
            set_focus_flag(background, ev.type == SDL_EVENT_WILL_ENTER_BACKGROUND); break;
        case SDL_EVENT_KEY_DOWN: case SDL_EVENT_KEY_UP: {
            if (!focused() || ev.key.repeat) break;
            const bool down = ev.type == SDL_EVENT_KEY_DOWN;
            if (down && ev.key.scancode == SDL_SCANCODE_R) restart();
            else if (down && (ev.key.scancode == SDL_SCANCODE_ESCAPE || ev.key.scancode == SDL_SCANCODE_P))
                toggle_pause();
            else if (!paused) input.key(ev.key.scancode, down);
            break;
        }
        case SDL_EVENT_GAMEPAD_ADDED: find_pad(); break;
        case SDL_EVENT_GAMEPAD_REMOVED:
            if (ev.gdevice.which == pad_id && pad_id != 0) {
                if (pad) SDL_CloseGamepad(pad);
                pad = nullptr; pad_id = 0; input.clear_pad();
                if (!smoke) find_pad();
            }
            break;
        case SDL_EVENT_GAMEPAD_AXIS_MOTION:
            if (focused() && !paused && pad_id != 0 && ev.gaxis.which == pad_id && ev.gaxis.axis == SDL_GAMEPAD_AXIS_LEFTX)
                input.axis(ev.gaxis.value);
            break;
        case SDL_EVENT_GAMEPAD_BUTTON_DOWN: case SDL_EVENT_GAMEPAD_BUTTON_UP:
            if (focused() && pad_id != 0 && ev.gbutton.which == pad_id) {
                const bool down = ev.type == SDL_EVENT_GAMEPAD_BUTTON_DOWN;
                if (down && ev.gbutton.button == SDL_GAMEPAD_BUTTON_START) toggle_pause();
                else if (!paused) input.button(ev.gbutton.button, down);
            }
            break;
        }
    }
    void tick() {
        const auto actions = neutral ? 0 : input.sample();
        neutral = false;
        room.step(actions);
        for (auto e : room.events()) {
            const auto tick = static_cast<int>(room.tick());
            if (e == "jump") last_jump = tick;
            else if (e == "throw") last_throw = tick;
            else if (e == "land") last_land = tick;
            else if (e == "spearStick") last_stick = tick;
            else if (e == "death") { restart(); break; }
        }
    }
    void smoke_input() {
        auto key = [this](SDL_Scancode code, bool down) {
            SDL_Event e{}; e.type = down ? SDL_EVENT_KEY_DOWN : SDL_EVENT_KEY_UP;
            e.key.scancode = code; event(e);
        };
        // Same player inputs as running-jump-throw.json. Release C before its
        // tick is sampled to exercise the short-tap latch as well.
        if (room.tick() == 0) key(SDL_SCANCODE_RIGHT,true);
        if (room.tick() == 2) { key(SDL_SCANCODE_C,true); key(SDL_SCANCODE_C,false); }
        if (room.tick() == 6) key(SDL_SCANCODE_RIGHT,false);
    }
};

// Run synthetic events through the production adapter without requiring a
// connected pad. The scripted 48-tick keyboard run follows on a fresh room.
bool check_controls(Player& p) {
    namespace a = ngp::action;
    p.pad_id = 1;
    auto axis = [&](Sint16 x) {
        SDL_Event e{}; e.type = SDL_EVENT_GAMEPAD_AXIS_MOTION; e.gaxis.which = 1;
        e.gaxis.axis = SDL_GAMEPAD_AXIS_LEFTX; e.gaxis.value = x; p.event(e);
    };
    auto button = [&](SDL_GamepadButton b, bool down) {
        SDL_Event e{}; e.type = down ? SDL_EVENT_GAMEPAD_BUTTON_DOWN : SDL_EVENT_GAMEPAD_BUTTON_UP;
        e.gbutton.which = 1; e.gbutton.button = static_cast<Uint8>(b); p.event(e);
    };
    auto simple = [&](SDL_EventType type) { SDL_Event e{}; e.type = type; p.event(e); };
    axis(16383); if (p.input.sample()) return false;
    axis(-16383); if (p.input.sample()) return false;
    axis(-16384); if (p.input.sample() != a::left) return false;
    axis(16384); if (p.input.sample() != a::right) return false;
    // The trigger buttons are released before the tick. Both edges must survive.
    button(SDL_GAMEPAD_BUTTON_SOUTH,true); button(SDL_GAMEPAD_BUTTON_WEST,true);
    button(SDL_GAMEPAD_BUTTON_SOUTH,false); button(SDL_GAMEPAD_BUTTON_WEST,false);
    const auto start = p.room.hero();
    p.tick();
    if (p.last_jump != 1 || p.last_throw != 1 || p.room.hero().x <= start.x ||
        p.room.hero().y >= start.y || p.input.sample() != a::right) return false;
    button(SDL_GAMEPAD_BUTTON_NORTH,true); if (p.input.sample() != (a::right | a::swap)) return false;
    // Unplugging a controller releases its own bits and preserves keyboard state.
    p.input.key(SDL_SCANCODE_A,true);
    p.input.key(SDL_SCANCODE_J,true);
    button(SDL_GAMEPAD_BUTTON_WEST,true); button(SDL_GAMEPAD_BUTTON_WEST,false);
    if (!(p.input.sample() & a::throw_weapon) || !(p.input.sample() & a::throw_weapon)) return false;
    p.input.key(SDL_SCANCODE_J,false);
    p.input.key(SDL_SCANCODE_Z,true); p.input.key(SDL_SCANCODE_Z,false);
    button(SDL_GAMEPAD_BUTTON_WEST,true);
    SDL_Event removed{}; removed.type = SDL_EVENT_GAMEPAD_REMOVED; removed.gdevice.which = 1;
    p.event(removed);
    if (p.input.sample() != (a::left | a::jump) || p.input.sample() != a::left) return false;
    // A held direction and a tap in the queue must not leak across focus loss.
    p.input.key(SDL_SCANCODE_C,true);
    simple(SDL_EVENT_WINDOW_FOCUS_LOST);
    SDL_Event key{}; key.type = SDL_EVENT_KEY_DOWN; key.key.scancode = SDL_SCANCODE_J;
    p.event(key);
    simple(SDL_EVENT_WINDOW_FOCUS_GAINED);
    if (!p.focused() || p.input.sample()) return false;
    p.event(key); simple(SDL_EVENT_WILL_ENTER_BACKGROUND);
    if (p.focused() || p.input.sample()) return false;
    simple(SDL_EVENT_DID_ENTER_FOREGROUND);
    p.restart();
    return p.focused();
}

#ifdef __EMSCRIPTEN__
// Browser acceptance tests use the same observed state that the renderer draws.
Player* observed = nullptr;
bool canvas_has_focus = false;
#endif

SDL_AppResult fail(const char* message) {
    SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "%s: %s", message, SDL_GetError());
    return SDL_APP_FAILURE;
}
}

#ifdef __EMSCRIPTEN__
extern "C" {
EMSCRIPTEN_KEEPALIVE void ngp_canvas_focus(int focused) {
    canvas_has_focus = focused != 0;
    if (observed) observed->set_focus_flag(observed->canvas_focus, canvas_has_focus);
}
EMSCRIPTEN_KEEPALIVE int ngp_hero_x() { return observed ? observed->room.hero().x : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_hero_y() { return observed ? observed->room.hero().y : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_spear_count() { return observed ? static_cast<int>(observed->room.spears().size()) : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_room_tick() { return observed ? static_cast<int>(observed->room.tick()) : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_last_jump_tick() { return observed ? observed->last_jump : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_last_throw_tick() { return observed ? observed->last_throw : -1; }
}
#endif

SDL_AppResult SDLCALL SDL_AppInit(void** state, int argc, char** argv) {
    try {
        SDL_SetAppMetadata("No Goblins Please", room_revision, "art.pwl.nogoblinsplease");
        bool smoke = false;
        for (int i = 1; i < argc; ++i) {
            if (std::string_view(argv[i]) == "--smoke") smoke = true;
            else { SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "Usage: ngp-room [--smoke]"); return SDL_APP_FAILURE; }
        }
#ifndef __EMSCRIPTEN__
        if (smoke) {
            SDL_SetHint(SDL_HINT_VIDEO_DRIVER, "dummy");
            SDL_SetHint(SDL_HINT_RENDER_DRIVER, "software");
        }
#else
        SDL_SetHint(SDL_HINT_EMSCRIPTEN_KEYBOARD_ELEMENT, "#canvas");
#endif
        SDL_SetHint(SDL_HINT_MAIN_CALLBACK_RATE, "60");
        if (!SDL_Init(SDL_INIT_VIDEO | SDL_INIT_GAMEPAD)) return fail("SDL initialisation");
        auto p = std::make_unique<Player>();
        p->smoke = smoke;
        const int w = p->room.columns() * ngp::host::tile_size;
        const int h = p->room.rows() * ngp::host::tile_size + ngp::host::hud_height + ngp::host::foot_height;
        const SDL_WindowFlags flags = SDL_WINDOW_RESIZABLE | SDL_WINDOW_HIGH_PIXEL_DENSITY | (smoke ? SDL_WINDOW_HIDDEN : 0);
        if (!SDL_CreateWindowAndRenderer("No Goblins Please | The Cloister", w*3/2, h*3/2,
                                         flags, &p->window, &p->renderer)) return fail("Room window");
        if (!SDL_SetRenderLogicalPresentation(p->renderer,w,h,SDL_LOGICAL_PRESENTATION_LETTERBOX))
            return fail("Logical resolution");
        if (smoke) {
            if (!check_controls(*p)) {
                SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "Controller or focus input smoke failed");
                return SDL_APP_FAILURE;
            }
        } else p->find_pad();
        p->clock_reset();
#ifdef __EMSCRIPTEN__
        p->set_focus_flag(p->canvas_focus, canvas_has_focus);
        observed = p.get();
#endif
        *state = p.release();
        return SDL_APP_CONTINUE;
    } catch (const std::exception& e) {
        SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "%s",e.what()); return SDL_APP_FAILURE;
    }
}

SDL_AppResult SDLCALL SDL_AppEvent(void* state, SDL_Event* e) {
    if (e->type == SDL_EVENT_QUIT || e->type == SDL_EVENT_WINDOW_CLOSE_REQUESTED) return SDL_APP_SUCCESS;
    auto& p = *static_cast<Player*>(state);
    if (!p.smoke) p.event(*e);
    return SDL_APP_CONTINUE;
}

SDL_AppResult SDLCALL SDL_AppIterate(void* state) {
    auto& p = *static_cast<Player*>(state);
    try {
        if (p.smoke) { p.smoke_input(); p.tick(); }
        else if (p.focused() && !p.paused) {
            // Integer ticks. Bound catch-up to six steps after a stall.
            const auto now = SDL_GetTicksNS();
            p.credit += std::min<Uint64>(now-p.last, SDL_NS_PER_SECOND/10) * 60;
            p.last = now;
            while (p.credit >= SDL_NS_PER_SECOND) { p.credit -= SDL_NS_PER_SECOND; p.tick(); }
        }
        ngp::host::draw(p.renderer,p.room,p.paused || !p.focused());
        if (!SDL_RenderPresent(p.renderer)) return fail("Presenting room");
        if (p.smoke && ++p.smoke_frames == 48) {
            if (p.room.tick() != 48 || p.last_jump != 3 || p.last_throw != 3 || p.last_stick != 31 || p.last_land != 38) {
                SDL_LogError(SDL_LOG_CATEGORY_APPLICATION,"Unexpected room events: %d %d %d %d",
                             p.last_jump,p.last_throw,p.last_stick,p.last_land);
                return SDL_APP_FAILURE;
            }
            SDL_Log("Room smoke passed: 48 ticks, jump and throw at 3, spear stuck at 31, landed at 38.");
            return SDL_APP_SUCCESS;
        }
        return SDL_APP_CONTINUE;
    } catch (const std::exception& e) {
        SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "%s",e.what()); return SDL_APP_FAILURE;
    }
}

void SDLCALL SDL_AppQuit(void* state, SDL_AppResult) {
#ifdef __EMSCRIPTEN__
    observed = nullptr;
#endif
    delete static_cast<Player*>(state);
}
