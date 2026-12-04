#define SDL_MAIN_USE_CALLBACKS 1
#include <SDL3/SDL.h>
#include <SDL3/SDL_main.h>
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#else
#include <CLI/CLI.hpp>
#endif

#include "input.hpp"
#include "recording.hpp"
#include "render.hpp"
#include "room_level.hpp"
#include "room_build.hpp"
#include <algorithm>
#include <array>
#include <utility>
#include <exception>
#include <memory>
#include <span>
#include <stdexcept>
#include <string_view>

namespace {

enum class Scene { encounter = 1, cloister, gap, ledge, ladder, knives };

struct RoomInfo {
    std::string_view map;
    const char* title;
    const char* id;
    std::span<const ngp::InputRun> gate_runs{};
};
constexpr auto rooms = std::array{
    RoomInfo{encounter_level, "THE FIRST HOLLOW", "first-hollow"},
    RoomInfo{room_level, "THE CLOISTER", "test-room"},
    RoomInfo{gap_level, "THE FIRST GAP", "first-gap", gap_replay_runs},
    RoomInfo{ledge_level, "THE HIGH LEDGE", "high-ledge", ledge_replay_runs},
    RoomInfo{ladder_level, "THE GATE LADDER", "gate-ladder", ladder_replay_runs},
    RoomInfo{knives_level, "GATE KNIVES", "gate-knives", knives_replay_runs}
};
constexpr const RoomInfo& room_info(Scene scene) { return rooms[static_cast<int>(scene) - 1]; }
constexpr Scene next_scene(Scene scene) {
    return static_cast<Scene>(static_cast<int>(scene) % rooms.size() + 1);
}

struct Player {
    Scene scene = Scene::knives;
    std::optional<ngp::ReplayStart> start;
    ngp::Room room{knives_level, ngp::JumpMode::fixed};
    ngp::host::Input input;
    ngp::host::Recording recording;
    SDL_Window* window = nullptr;
    SDL_Renderer* renderer = nullptr;
    SDL_Gamepad* pad = nullptr;
    SDL_JoystickID pad_id = 0;
    bool window_focus = true, canvas_focus = true, background = false;
    bool paused = false, neutral = false, smoke = false;
    Uint64 last = 0, credit = 0;
    int last_jump = -1, last_throw = -1, last_stick = -1, last_land = -1;
    int last_spawn = -1, last_defeat = -1;

    ~Player() {
        if (pad) SDL_CloseGamepad(pad);
        SDL_DestroyRenderer(renderer);
        SDL_DestroyWindow(window);
    }
    void clock_reset() { last = SDL_GetTicksNS(); credit = 0; }
    void restart() {
        recording.run(room_info(scene).id, start);
        room = ngp::Room(room_info(scene).map, ngp::JumpMode::fixed, start);
        input.clear(); paused = false; neutral = false;
        last_jump = last_throw = last_stick = last_land = last_spawn = last_defeat = -1;
        clock_reset();
    }
    void select(Scene choice, std::optional<ngp::ReplayStart> spawn = {}) {
        scene = choice;
        start = spawn;
        restart();
        if (renderer && !SDL_SetRenderLogicalPresentation(renderer, ngp::host::width(room),
                ngp::host::height(room), SDL_LOGICAL_PRESENTATION_LETTERBOX))
            throw std::runtime_error(SDL_GetError());
    }
    void practise_ledge() { select(Scene::ledge, ngp::ReplayStart{25, 11, 3}); }
    void practise_platform() {
        if (scene == Scene::knives) select(Scene::knives, ngp::ReplayStart{32, 4, 3});
        else select(Scene::ladder, ngp::ReplayStart{32, 9, 3});
    }
    const char* title() const {
        if (!start) return room_info(scene).title;
        if (scene == Scene::knives) return "KNIFE PRACTICE";
        return scene == Scene::ladder ? "LADDER PRACTICE" : "LEDGE PRACTICE";
    }
    bool focused() const { return window_focus && canvas_focus && !background; }
    void set_focus_flag(bool& flag, bool value) {
        const bool was_focused = focused();
        flag = value;
        if (was_focused != focused()) {
            recording.control(room.tick(), focused() ? "focus-gained" : "focus-lost");
            input.clear(); neutral = true; clock_reset();
        }
    }
    void toggle_pause() {
        paused = !paused; recording.control(room.tick(), paused ? "pause" : "resume"); input.clear(); neutral = true; clock_reset();
    }
    void find_pad() {
        if (pad) return;
        int n = 0;
        auto* ids = SDL_GetGamepads(&n);
        for (int i = 0; i < n && !pad; ++i) {
            pad = SDL_OpenGamepad(ids[i]);
            if (pad) { pad_id = ids[i]; recording.control(room.tick(), "controller-connected"); }
        }
        SDL_free(ids);
    }
    void event(const SDL_Event& ev) {
        switch (ev.type) {
        case SDL_EVENT_WINDOW_FOCUS_LOST: case SDL_EVENT_WINDOW_FOCUS_GAINED:
            set_focus_flag(window_focus, ev.type == SDL_EVENT_WINDOW_FOCUS_GAINED); break;
        case SDL_EVENT_WILL_ENTER_BACKGROUND: case SDL_EVENT_DID_ENTER_FOREGROUND:
            recording.control(room.tick(), ev.type == SDL_EVENT_WILL_ENTER_BACKGROUND ? "background" : "foreground");
            set_focus_flag(background, ev.type == SDL_EVENT_WILL_ENTER_BACKGROUND); break;
        case SDL_EVENT_KEY_DOWN: case SDL_EVENT_KEY_UP: {
            if (!focused() || ev.key.repeat) break;
            const bool down = ev.type == SDL_EVENT_KEY_DOWN;
            recording.key(room.tick(), ev.key.scancode, down);
            if (down && ev.key.scancode == SDL_SCANCODE_1) select(Scene::encounter);
            else if (down && ev.key.scancode == SDL_SCANCODE_2) select(Scene::cloister);
            else if (down && ev.key.scancode == SDL_SCANCODE_3) select(Scene::gap);
            else if (down && ev.key.scancode == SDL_SCANCODE_4) select(Scene::ledge);
            else if (down && ev.key.scancode == SDL_SCANCODE_5) select(Scene::ladder);
            else if (down && ev.key.scancode == SDL_SCANCODE_6) select(Scene::knives);
            else if (down && ev.key.scancode == SDL_SCANCODE_T) practise_platform();
            else if (down && ev.key.scancode == SDL_SCANCODE_L) practise_ledge();
            else if (down && ev.key.scancode == SDL_SCANCODE_R) restart();
            else if (down && (ev.key.scancode == SDL_SCANCODE_ESCAPE || ev.key.scancode == SDL_SCANCODE_P))
                toggle_pause();
            else if (!paused) input.key(ev.key.scancode, down);
            break;
        }
        case SDL_EVENT_GAMEPAD_ADDED: find_pad(); break;
        case SDL_EVENT_GAMEPAD_REMOVED:
            if (ev.gdevice.which == pad_id && pad_id != 0) {
                recording.control(room.tick(), "controller-disconnected");
                if (pad) SDL_CloseGamepad(pad);
                pad = nullptr; pad_id = 0; input.clear_pad();
                if (!smoke) find_pad();
            }
            break;
        case SDL_EVENT_GAMEPAD_AXIS_MOTION:
            if (focused() && !paused && pad_id != 0 && ev.gaxis.which == pad_id) {
                recording.axis(room.tick(), ev.gaxis.axis, ev.gaxis.value);
                input.axis(ev.gaxis.axis, ev.gaxis.value);
            }
            break;
        case SDL_EVENT_GAMEPAD_BUTTON_DOWN: case SDL_EVENT_GAMEPAD_BUTTON_UP:
            if (focused() && pad_id != 0 && ev.gbutton.which == pad_id) {
                const bool down = ev.type == SDL_EVENT_GAMEPAD_BUTTON_DOWN;
                recording.button(room.tick(), ev.gbutton.button, down);
                if (down && ev.gbutton.button == SDL_GAMEPAD_BUTTON_BACK)
                    select(next_scene(scene));
                else if (down && ev.gbutton.button == SDL_GAMEPAD_BUTTON_LEFT_SHOULDER)
                    practise_platform();
                else if (down && ev.gbutton.button == SDL_GAMEPAD_BUTTON_RIGHT_SHOULDER)
                    practise_ledge();
                else if (down && ev.gbutton.button == SDL_GAMEPAD_BUTTON_START) {
                    if (room.mode() == "gameover") restart();
                    else toggle_pause();
                }
                else if (!paused) input.button(ev.gbutton.button, down);
            }
            break;
        }
    }
    void tick() {
        const auto actions = neutral ? 0 : input.sample();
        neutral = false;
        room.step(actions, recording.observer());
        for (auto e : room.events()) {
            const auto tick = static_cast<int>(room.tick());
            if (e == "jump") last_jump = tick;
            else if (e == "throw") last_throw = tick;
            else if (e == "land") last_land = tick;
            else if (e == "spearStick") last_stick = tick;
            else if (e == "enemySpawn") last_spawn = tick;
            else if (e == "enemyDie") last_defeat = tick;
            else if (e == "death" && scene == Scene::cloister) { restart(); break; }
        }
    }
    void smoke_input() {
        auto key = [this](SDL_Scancode code, bool down) {
            SDL_Event e{}; e.type = down ? SDL_EVENT_KEY_DOWN : SDL_EVENT_KEY_UP;
            e.key.scancode = code; event(e);
        };
        if (const auto runs = room_info(scene).gate_runs; !runs.empty()) {
            // Drive the same SDL input path with the bundled gate bot's recorded buttons.
            auto tick = room.tick();
            std::uint8_t previous = 0;
            for (const auto& run : runs) {
                if (tick >= run.count) { tick -= run.count; previous = run.actions; continue; }
                if (tick == 0) {
                    // A held button produces one press and one release in a physical playtest.
                    auto edge = [&](SDL_Scancode code, std::uint8_t bit) {
                        if ((previous ^ run.actions) & bit) key(code, run.actions & bit);
                    };
                    using namespace ngp::action;
                    edge(SDL_SCANCODE_LEFT, left); edge(SDL_SCANCODE_RIGHT, right);
                    edge(SDL_SCANCODE_UP, up); edge(SDL_SCANCODE_DOWN, down);
                    edge(SDL_SCANCODE_SPACE, jump); edge(SDL_SCANCODE_J, throw_weapon); edge(SDL_SCANCODE_K, swap);
                }
                return;
            }
            throw std::runtime_error("Gate smoke outlasted the bundled replay");
        }
        if (scene == Scene::encounter) {
            // Opening of greybox-gate-bot: hold right, combine jump and throw at 49,
            // then turn on tick 85. Send SDL events through the player input path.
            if (room.tick() == 0) key(SDL_SCANCODE_RIGHT,true);
            if (room.tick() == 48) { key(SDL_SCANCODE_C,true); key(SDL_SCANCODE_C,false); }
            if (room.tick() == 84) { key(SDL_SCANCODE_RIGHT,false); key(SDL_SCANCODE_LEFT,true); }
            return;
        }
        // Same player inputs as running-jump-throw.json. Release C before its
        // tick is sampled to exercise the short-tap latch as well.
        if (room.tick() == 0) key(SDL_SCANCODE_RIGHT,true);
        if (room.tick() == 2) { key(SDL_SCANCODE_C,true); key(SDL_SCANCODE_C,false); }
        if (room.tick() == 6) key(SDL_SCANCODE_RIGHT,false);
    }
};

// Run synthetic events through the production adapter without requiring a
// connected pad. Each keyboard smoke then starts in its original room.
bool check_controls(Player& p) {
    namespace a = ngp::action;
    p.pad_id = 1;
    auto axis = [&](Sint16 x, Uint8 which = SDL_GAMEPAD_AXIS_LEFTX) {
        SDL_Event e{}; e.type = SDL_EVENT_GAMEPAD_AXIS_MOTION; e.gaxis.which = 1;
        e.gaxis.axis = which; e.gaxis.value = x; p.event(e);
    };
    auto button = [&](SDL_GamepadButton b, bool down) {
        SDL_Event e{}; e.type = down ? SDL_EVENT_GAMEPAD_BUTTON_DOWN : SDL_EVENT_GAMEPAD_BUTTON_UP;
        e.gbutton.which = 1; e.gbutton.button = static_cast<Uint8>(b); p.event(e);
    };
    auto simple = [&](SDL_EventType type) { SDL_Event e{}; e.type = type; p.event(e); };
    const auto initial_scene = p.scene;
    for (std::size_t i = 0; i < rooms.size(); ++i) {
        const auto previous = p.scene;
        button(SDL_GAMEPAD_BUTTON_BACK,true); button(SDL_GAMEPAD_BUTTON_BACK,false);
        if (p.scene != next_scene(previous) || p.room.has_encounter() != (p.scene != Scene::cloister)) return false;
    }
    if (p.scene != initial_scene) return false;
    axis(16384);
    button(SDL_GAMEPAD_BUTTON_SOUTH,true);
    button(SDL_GAMEPAD_BUTTON_RIGHT_SHOULDER,true); button(SDL_GAMEPAD_BUTTON_RIGHT_SHOULDER,false);
    if (p.scene != Scene::ledge || !p.start || p.room.score() != 0 || p.room.lives() != 3 ||
        !p.room.hero().grounded || p.room.hero().x != 402*256 || p.room.hero().y != 160*256 ||
        p.input.sample() || p.room.tick() != 0) return false;
    button(SDL_GAMEPAD_BUTTON_LEFT_SHOULDER,true); button(SDL_GAMEPAD_BUTTON_LEFT_SHOULDER,false);
    if (p.scene != Scene::ladder || !p.start || !p.room.hero().grounded || p.room.hero().x != 514*256 ||
        p.room.hero().y != 128*256 || p.room.lives() != 3 || p.room.score() != 0 || p.input.sample()) return false;
    axis(-16383, SDL_GAMEPAD_AXIS_LEFTY); if (p.input.sample()) return false;
    axis(-16384, SDL_GAMEPAD_AXIS_LEFTY); p.tick();
    if (!p.room.climbing() || p.room.hero().y != 127*256) return false;
    axis(0, SDL_GAMEPAD_AXIS_LEFTY); p.tick();
    if (!p.room.climbing() || p.room.hero().y != 127*256) return false;
    button(SDL_GAMEPAD_BUTTON_DPAD_DOWN,true); p.tick(); button(SDL_GAMEPAD_BUTTON_DPAD_DOWN,false);
    if (p.room.hero().y != 128*256) return false;
    // Unrelated axes, opposite directions and focus changes must not introduce a ghost climb.
    axis(-32768, SDL_GAMEPAD_AXIS_RIGHTY); if (p.input.sample()) return false;
    axis(16384, SDL_GAMEPAD_AXIS_LEFTY); button(SDL_GAMEPAD_BUTTON_DPAD_UP,true);
    if (p.input.sample() != (a::down | a::up)) return false;
    simple(SDL_EVENT_WINDOW_FOCUS_LOST); simple(SDL_EVENT_WINDOW_FOCUS_GAINED);
    if (p.input.sample()) return false;
    p.select(Scene::knives);
    button(SDL_GAMEPAD_BUTTON_LEFT_SHOULDER,true); button(SDL_GAMEPAD_BUTTON_LEFT_SHOULDER,false);
    if (!p.start || !p.room.hero().grounded || p.room.hero().x != 514*256 || p.room.hero().y != 48*256 ||
        p.room.active_weapon() != "spear" || !p.room.spare_weapon().empty()) return false;
    axis(16384);
    for (int i = 0; i < 29; ++i) p.tick();
    if (p.room.active_weapon() != "knives" || p.room.spare_weapon() != "spear" || p.room.score() != 0) return false;
    axis(0);
    button(SDL_GAMEPAD_BUTTON_WEST,true); button(SDL_GAMEPAD_BUTTON_WEST,false); p.tick();
    const auto& fan = p.room.projectiles();
    if (fan.size() != 3 || !std::all_of(fan.begin(), fan.end(), [](const auto& shot) { return shot.knife; })) return false;
    button(SDL_GAMEPAD_BUTTON_NORTH,true); button(SDL_GAMEPAD_BUTTON_NORTH,false); p.tick();
    if (p.room.active_weapon() != "spear" || p.room.spare_weapon() != "knives") return false;
    p.select(initial_scene);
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
EMSCRIPTEN_KEEPALIVE int ngp_start_capture() {
    if (!observed) return 0;
    observed->restart();
    observed->recording.capture.begin(room_info(observed->scene).id, observed->start, room_revision);
    return 1;
}
EMSCRIPTEN_KEEPALIVE void ngp_download_capture() {
    if (observed) observed->recording.capture.download();
}
EMSCRIPTEN_KEEPALIVE void ngp_canvas_focus(int focused) {
    const bool next = focused != 0;
    if (canvas_has_focus == next) return;
    canvas_has_focus = next;
    if (observed) {
        observed->set_focus_flag(observed->canvas_focus, next);
        // SDL listens for keys on the canvas. A release on another element never
        // reaches SDL, which would mark the next press of that key as a repeat.
        if (!next) SDL_ResetKeyboard();
    }
}
EMSCRIPTEN_KEEPALIVE int ngp_hero_x() { return observed ? observed->room.hero().x : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_hero_y() { return observed ? observed->room.hero().y : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_scene() { return observed ? static_cast<int>(observed->scene) : 0; }
EMSCRIPTEN_KEEPALIVE int ngp_lives() { return observed ? static_cast<int>(observed->room.lives()) : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_score() { return observed ? observed->room.score() : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_hollow_count() { return observed ? static_cast<int>(observed->room.hollows().size()) : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_climbing() { return observed && observed->room.climbing(); }
EMSCRIPTEN_KEEPALIVE int ngp_grounded() { return observed && observed->room.hero().grounded; }
EMSCRIPTEN_KEEPALIVE int ngp_last_stick_tick() { return observed ? observed->last_stick : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_knives_equipped() { return observed && observed->room.active_weapon() == "knives"; }
EMSCRIPTEN_KEEPALIVE int ngp_knife_count() {
    if (!observed) return 0;
    const auto& shots = observed->room.projectiles();
    return static_cast<int>(std::count_if(shots.begin(), shots.end(), [](const auto& shot) { return shot.knife; }));
}
EMSCRIPTEN_KEEPALIVE int ngp_spear_count() {
    return observed ? static_cast<int>(observed->room.projectiles().size()) - ngp_knife_count() : -1;
}
EMSCRIPTEN_KEEPALIVE int ngp_room_tick() { return observed ? static_cast<int>(observed->room.tick()) : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_last_jump_tick() { return observed ? observed->last_jump : -1; }
EMSCRIPTEN_KEEPALIVE int ngp_last_throw_tick() { return observed ? observed->last_throw : -1; }
}
#endif

SDL_AppResult SDLCALL SDL_AppInit(void** state, int argc, char** argv) {
    try {
        SDL_SetAppMetadata("No Goblins Please", room_revision, "art.pwl.nogoblinsplease");
        bool smoke = false;
        Scene scene = Scene::knives;
#ifndef __EMSCRIPTEN__
        std::string log_path;
        CLI::App app{"Play the portable C++ rooms.", "ngp-room"};
        auto* checks = app.add_option_group("Checks", "Run one deterministic room check and exit");
        bool cloister = false, hollow = false, gap = false, ledge = false, ladder = false, knives = false;
        checks->add_flag("--smoke", cloister);
        checks->add_flag("--smoke-encounter", hollow);
        checks->add_flag("--smoke-gap", gap);
        checks->add_flag("--smoke-ledge", ledge);
        checks->add_flag("--smoke-ladder", ladder);
        checks->add_flag("--smoke-knives", knives);
        checks->require_option(0, 1);
        auto* record_option = app.add_option("--playtest-log", log_path, "Write a new local JSONL playtest recording")->type_name("FILE");
        try { app.parse(argc, argv); }
        catch (const CLI::ParseError& error) { return app.exit(error) == 0 ? SDL_APP_SUCCESS : SDL_APP_FAILURE; }
        smoke = cloister || hollow || gap || ledge || ladder || knives;
        if (cloister) scene = Scene::cloister;
        if (hollow) scene = Scene::encounter;
        if (gap) scene = Scene::gap;
        if (ledge) scene = Scene::ledge;
        if (ladder) scene = Scene::ladder;
#endif
#ifndef __EMSCRIPTEN__
        if (smoke) {
            SDL_SetHint(SDL_HINT_VIDEO_DRIVER, "dummy");
            SDL_SetHint(SDL_HINT_RENDER_DRIVER, "software");
        }
#else
        SDL_SetHint(SDL_HINT_EMSCRIPTEN_KEYBOARD_ELEMENT, "#canvas");
#endif
        SDL_SetHint(SDL_HINT_MAIN_CALLBACK_RATE, smoke ? "0" : "60");
        if (!SDL_Init(SDL_INIT_VIDEO | SDL_INIT_GAMEPAD)) return fail("SDL initialisation");
        auto p = std::make_unique<Player>();
        p->smoke = smoke;
        p->select(scene);
        const int w = ngp::host::width(p->room), h = ngp::host::height(p->room);
        const SDL_WindowFlags flags = SDL_WINDOW_RESIZABLE | SDL_WINDOW_HIGH_PIXEL_DENSITY | (smoke ? SDL_WINDOW_HIDDEN : 0);
        if (!SDL_CreateWindowAndRenderer("No Goblins Please | C++ Playtest", 800, 540,
                                         flags, &p->window, &p->renderer)) return fail("Room window");
        if (!SDL_SetRenderLogicalPresentation(p->renderer,w,h,SDL_LOGICAL_PRESENTATION_LETTERBOX))
            return fail("Logical resolution");
        if (smoke) {
            if (!check_controls(*p)) {
                SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "Controller or focus input smoke failed");
                return SDL_APP_FAILURE;
            }
        }
#ifndef __EMSCRIPTEN__
        if (record_option->count()) {
            p->recording.log = std::make_unique<ngp::PlaytestLog>(std::filesystem::path(std::u8string(log_path.begin(), log_path.end())), room_revision);
            p->recording.run(room_info(scene).id, p->start);
        }
#endif
        if (!smoke) p->find_pad();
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
    try {
        if (!p.smoke) p.event(*e);
        return SDL_APP_CONTINUE;
    } catch (const std::exception& error) {
        SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "%s", error.what()); return SDL_APP_FAILURE;
    }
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
        ngp::host::draw(p.renderer,p.room,p.title(),p.paused || !p.focused(),
                        p.last_defeat >= 0 && p.room.tick() - static_cast<unsigned>(p.last_defeat) < 70);
        if (!SDL_RenderPresent(p.renderer)) return fail("Presenting room");
        if (p.smoke) {
            const auto tick = p.room.tick();
            if (!room_info(p.scene).gate_runs.empty() && tick == 444 &&
                (p.last_jump != 409 || p.last_land != 444 || !p.room.hero().grounded ||
                 p.room.hero().x + ngp::RoomHero::width <= 16 * ngp::Room::tile_size))
                throw std::runtime_error("The bot missed the far bank on tick 444");
            if (p.scene == Scene::ladder || p.scene == Scene::knives) {
                if (tick == 919 && (!p.room.climbing() || p.room.hero().x != 514*256 ||
                    p.room.hero().y != 127*256))
                    throw std::runtime_error("Gate Ladder climb diverged on tick 919");
                if (tick == 998) {
                    if (p.room.climbing() || !p.room.hero().grounded || p.room.hero().x != 514*256 ||
                        p.room.hero().y != 48*256 || p.room.score() != 600 || p.room.lives() != 3)
                        throw std::runtime_error("Gate Ladder dismount diverged on tick 998");
                    if (p.scene == Scene::ladder) {
                        SDL_Log("Gate Ladder smoke passed: climbed on 919 and stood on top on 998 with 600 points and three lives.");
                        return SDL_APP_SUCCESS;
                    }
                }
            }
            if (p.scene == Scene::knives && (tick == 1026 || tick == 1027)) {
                const bool collected = tick == 1027;
                const auto& pickups = p.room.weapon_pickups();
                if (pickups.size() != 1 || pickups[0].taken != collected ||
                    (p.room.active_weapon() == "knives") != collected ||
                    (p.room.spare_weapon() == "spear") != collected ||
                    p.room.score() != 600 || p.room.lives() != 3)
                    throw std::runtime_error("Gate Knives pickup diverged");
                if (collected) {
                    const auto& events = p.room.events();
                    if (std::count(events.begin(), events.end(), "pickup") != 1)
                        throw std::runtime_error("Expected one pickup on tick 1027");
                    SDL_Log("Gate Knives smoke passed: knives equipped on tick 1027 with the spear in reserve.");
                    return SDL_APP_SUCCESS;
                }
            }
            if (p.scene == Scene::ledge && tick == 860) {
                if (p.last_jump != 835 || p.last_land != 860 || !p.room.hero().grounded ||
                    p.room.hero().x != 111104 || p.room.hero().y != 32768 || !p.room.hero().armour ||
                    p.room.score() != 600 || p.room.lives() != 3)
                    throw std::runtime_error("High Ledge replay diverged at or before tick 860");
                SDL_Log("High Ledge smoke passed: jumped on 835 and landed on 860 with 600 points and three lives.");
                return SDL_APP_SUCCESS;
            }
            if (p.scene == Scene::gap && tick == 537) {
                if (p.last_defeat != 509 || p.last_land != 537 || p.room.score() != 400 || p.room.lives() != 3)
                    throw std::runtime_error("First Gap replay diverged at or before tick 537");
                SDL_Log("First Gap smoke passed: crossed on 444 and landed on 537 with 400 points and three lives.");
                return SDL_APP_SUCCESS;
            }
            if (p.scene == Scene::encounter && tick == 87) {
                if (p.last_spawn != 39 || p.last_jump != 49 || p.last_throw != 49 ||
                    p.last_defeat != 59 || p.last_land != 87 || p.room.score() != 100 || p.room.lives() != 3)
                    throw std::runtime_error("First Hollow replay diverged at or before tick 87");
                SDL_Log("First Hollow smoke passed: spawned on 39, defeated on 59, landed on 87 with 100 points and three lives.");
                return SDL_APP_SUCCESS;
            }
            if (p.scene == Scene::cloister && tick == 48) {
                if (p.last_jump != 3 || p.last_throw != 3 || p.last_stick != 31 || p.last_land != 38)
                    throw std::runtime_error("Cloister replay diverged at or before tick 48");
                SDL_Log("Room smoke passed: 48 ticks, jump and throw at 3, spear stuck at 31, landed at 38.");
                return SDL_APP_SUCCESS;
            }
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
    auto* player = static_cast<Player*>(state);
#ifndef __EMSCRIPTEN__
    if (player && player->recording.log && !player->recording.log->finish())
        SDL_LogError(SDL_LOG_CATEGORY_APPLICATION, "Could not finish the playtest log; treat it as incomplete.");
#endif
    delete player;
}
