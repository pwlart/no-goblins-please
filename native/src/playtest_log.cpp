#include "ngp/playtest_log.hpp"

#include <nlohmann/json.hpp>
#include <spdlog/async.h>
#include <spdlog/sinks/callback_sink.h>

#include <algorithm>
#include <array>
#include <atomic>
#include <cstdio>
#include <cstring>
#include <stdexcept>
#include <type_traits>
#ifndef _WIN32
#include <fcntl.h>
#include <unistd.h>
#endif

namespace ngp {
namespace {

using Json = nlohmann::json;
using File = std::unique_ptr<std::FILE, decltype(&std::fclose)>;
constexpr std::size_t max_enemies = 32, max_projectiles = 32, max_events = 32;
using Name = std::array<char, 32>;

File create_file(const std::filesystem::path& path) {
    // Open exclusively so a previous session or an existing symlink is never replaced.
#ifdef _WIN32
    File file{_wfopen(path.c_str(), L"wbx"), std::fclose};
#else
    const int fd = ::open(path.c_str(), O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
    File file{fd < 0 ? nullptr : ::fdopen(fd, "wb"), std::fclose};
    if (fd >= 0 && !file) ::close(fd);
#endif
    if (!file) throw std::runtime_error("Cannot create playtest log. Choose a new file in an existing directory.");
    return file;
}

void write_line(std::FILE* file, const Json& row) {
    const auto text = row.dump();
    if (std::fwrite(text.data(), 1, text.size(), file) != text.size() || std::fputc('\n',file) == EOF)
        throw std::runtime_error("Cannot write playtest log");
}

// Only these static tokens can cross from the window/input adapter into a log.
// In particular an arbitrary key name, typed text or a device identifier cannot.
template<std::size_t N>
const char* token(std::string_view text, const char* const (&allowed)[N]) {
    const auto found = std::find(std::begin(allowed), std::end(allowed), text);
    return found == std::end(allowed) ? nullptr : *found;
}
constexpr const char* keys[] = {"left","right","up","down","a","d","w","s","space","z","j","x","c","k",
                                "1","2","3","4","5","6","l","t","r","p","escape"};
constexpr const char* buttons[] = {"dpad-left","dpad-right","dpad-up","dpad-down","south","east","west","north",
                                   "start","back","left-shoulder","right-shoulder"};
constexpr const char* axes[] = {"left-x","left-y"};
constexpr const char* controls[] = {"pause","resume","focus-lost","focus-gained","controller-connected",
                                    "controller-disconnected","background","foreground"};
// Only a map identifier belongs in the file. Custom community maps can use the
// same lowercase slug convention without teaching the logger about each room.
Name level_id(std::string_view value) {
    Name name{};
    if (value.empty() || value.size()>=name.size() ||
        !std::all_of(value.begin(), value.end(), [](char c) {
            return (c>='a' && c<='z') || (c>='0' && c<='9') || c=='-';
        })) value="unknown";
    std::memcpy(name.data(),value.data(),value.size());
    return name;
}

// These packets never leave the process. spdlog owns its copy before the
// producer returns. Only static allowlist labels use pointers. Variable-sized
// simulation state is copied by value; the worker never accesses the live Room.
enum class Kind { run, frame, input, control };
struct Header { std::uint64_t seq, run, tick; Kind kind; };
struct Run { Name level; bool custom_start; ReplayStart start; std::int64_t seed; JumpMode jump; };
struct Input { const char* device; const char* binding; int value; };
struct Frame {
    RoomHero hero;
    int facing;
    bool climbing;
    const char *mode, *active, *spare;
    std::int64_t score, lives;
    int hit_stop;
    std::uint8_t actions;
    std::size_t enemies, projectiles, events;
    std::size_t saved_events;
};
constexpr auto capacity = sizeof(Header) + sizeof(Frame) + max_enemies * sizeof(RoomHollow)
                        + max_projectiles * sizeof(RoomProjectile) + max_events * sizeof(Name);
static_assert(sizeof(Run) + sizeof(Header) <= capacity && sizeof(Input) + sizeof(Header) <= capacity);
struct Packet {
    char bytes[capacity];
    std::size_t size = 0;
    template<class T> void add(const T& value) {
        static_assert(std::is_trivially_copyable_v<T>);
        std::memcpy(bytes + size, &value, sizeof(T));
        size += sizeof(T);
    }
};
// The producer holds one packet on the stack. Only its used bytes enter the bounded queue.
static_assert(sizeof(Packet) <= 4096);
struct Reader {
    const char* next;
    template<class T> T pop() {
        static_assert(std::is_trivially_copyable_v<T>);
        T value;
        std::memcpy(&value, next, sizeof(T));
        next += sizeof(T);
        return value;
    }
};

Json decode(Reader& data) {
    const auto h = data.pop<Header>();
    Json j = {{"seq",h.seq}, {"run",h.run}, {"tick",h.tick}};
    if (h.kind == Kind::run) {
        const auto v = data.pop<Run>();
        j.update(Json{{"type","run"},{"level",v.level.data()},{"seed",v.seed},{"jumpMode",v.jump==JumpMode::fixed?"fixed":"air"}});
        j["start"] = v.custom_start ? Json{{"tx",v.start.tx},{"ty",v.start.ty},{"lives",v.start.lives}} : Json(nullptr);
    } else if (h.kind == Kind::input) {
        const auto v = data.pop<Input>();
        j.update(Json{{"type","input"},{"device",v.device},{"binding",v.binding},{"value",v.value}});
    } else if (h.kind == Kind::control) {
        j.update(Json{{"type","control"},{"event",data.pop<const char*>()}});
    } else {
        const auto f = data.pop<Frame>();
        j.update(Json{{"type","frame"},{"actions",f.actions},{"mode",f.mode},{"lives",f.lives},{"score",f.score},
                      {"hitStop",f.hit_stop},{"hero",{{"x",f.hero.x},{"y",f.hero.y},{"facing",f.facing},
                      {"grounded",f.hero.grounded},{"climbing",f.climbing},{"armour",f.hero.armour},
                      {"invuln",f.hero.invuln},{"body_height",f.hero.body_height}}}});
        if (f.active)
            j["inventory"] = {{"active", f.active}, {"spare", f.spare ? Json(f.spare) : Json(nullptr)}};
        auto enemies = Json::array(), projectiles = Json::array(), events = Json::array();
        for (std::size_t i=0; i<std::min(f.enemies,max_enemies); ++i) {
            const auto v=data.pop<RoomHollow>();
            enemies.push_back({{"x",v.x},{"y",v.y},{"dir",v.direction},{"riseTicks",v.rise_ticks},
                               {"spawner",v.spawner},{"vy",v.vy}});
        }
        for (std::size_t i=0; i<std::min(f.projectiles,max_projectiles); ++i) {
            const auto v=data.pop<RoomProjectile>();
            projectiles.push_back({{"x",v.x},{"y",v.y},{"dir",v.direction},{"stuck",v.stuck},{"ticksLeft",v.ticks_left}});
            if (v.knife) projectiles.back()["kind"] = "knives";
        }
        for (std::size_t i=0; i<f.saved_events; ++i) events.push_back(data.pop<Name>().data());
        j["omitted"] = {{"enemies",f.enemies-enemies.size()},{"spears",f.projectiles-projectiles.size()},{"events",f.events-events.size()}};
        j["enemies"]=std::move(enemies);
        j["spears"]=std::move(projectiles);
        j["events"]=std::move(events);
    }
    return j;
}

} // namespace

struct PlaytestLog::Impl {
    using Pool = spdlog::details::thread_pool;
    File file;
    std::shared_ptr<Pool> pool;
    std::shared_ptr<spdlog::async_logger> logger;
    std::uint64_t attempted=0, run=0, truncated=0;
    std::uint64_t written=0; // Worker only until the pool joins.
    std::atomic<bool> failed{false};

    Impl(const std::filesystem::path& path, std::string_view revision, std::size_t slots)
        : file(create_file(path)) {
        auto sink = std::make_shared<spdlog::sinks::callback_sink_st>([this](const spdlog::details::log_msg& message) {
            if (failed.load(std::memory_order_relaxed)) return;
            Reader data{message.payload.data()};
            write_line(file.get(), decode(data));
            ++written;
        });
        pool = std::make_shared<Pool>(slots, 1);
        logger = std::make_shared<spdlog::async_logger>("playtest", sink, pool, spdlog::async_overflow_policy::discard_new);
        logger->set_error_handler([this](const std::string&) { failed.store(true,std::memory_order_relaxed); });
        write_line(file.get(), {{"type","session"},{"schema",1},{"seq",0},{"revision",revision},
                                {"tickRate",60},{"unitsPerPixel",256},{"decals","not-modelled"}});
        if (std::fflush(file.get()) != 0) throw std::runtime_error("Cannot write playtest log header");
    }

    void begin(Packet& p, Kind kind, std::uint64_t tick) noexcept { p.add(Header{++attempted,run,tick,kind}); }

    void send(const Packet& p) noexcept {
        try {
            logger->log(spdlog::source_loc{}, spdlog::level::info, spdlog::string_view_t(p.bytes,p.size));
        } catch (...) { failed.store(true,std::memory_order_relaxed); }
    }

    bool finish() noexcept {
        if (!file) return !failed.load();
        pool.reset(); // Blocking termination marker follows every accepted record, then joins the worker.
        logger.reset();
        try {
            const auto dropped=attempted-written;
            write_line(file.get(), {{"type","end"},{"seq",attempted+1},{"attempted",attempted},{"written",written},
                                   {"dropped",dropped},{"truncated",truncated},{"complete",dropped==0 && truncated==0 && !failed.load()}});
        } catch (...) { failed.store(true); }
        if (std::fclose(file.release()) != 0) failed.store(true);
        return !failed.load();
    }
};

PlaytestLog::PlaytestLog(const std::filesystem::path& file, std::string_view revision, std::size_t slots) {
    if (slots == 0 || slots > 65536) throw std::invalid_argument("Playtest queue capacity must be between 1 and 65536");
    impl_ = std::make_unique<Impl>(file,revision,slots);
}
PlaytestLog::~PlaytestLog() { finish(); }
bool PlaytestLog::finish() noexcept { return impl_->finish(); }

void PlaytestLog::run(std::string_view level, std::optional<ReplayStart> start, std::int64_t seed, JumpMode jump) noexcept {
    auto& out=*impl_;
    if (!out.file) return;
    Packet p;
    ++out.run;
    out.begin(p,Kind::run,0);
    p.add(Run{level_id(level),start.has_value(),start.value_or(ReplayStart{}),seed,jump});
    out.send(p);
}

void PlaytestLog::input(std::uint64_t tick, std::string_view device, std::string_view binding, int value) noexcept {
    auto& out=*impl_;
    if (!out.file) return;
    const char* label=nullptr;
    bool axis=false;
    if (device=="keyboard") label=token(binding,keys);
    else if (device=="gamepad") {
        label=token(binding,buttons);
        if (!label) { label=token(binding,axes); axis=true; }
    }
    if (!label || value < (axis?-1:0) || value>1) return;
    Packet p;
    out.begin(p,Kind::input,tick);
    p.add(Input{device=="keyboard"?"keyboard":"gamepad",label,value});
    out.send(p);
}
void PlaytestLog::control(std::uint64_t tick, std::string_view event) noexcept {
    auto& out=*impl_;
    if (!out.file) return;
    if (const char* label=token(event,controls)) {
        Packet p;
        out.begin(p,Kind::control,tick);
        p.add(label);
        out.send(p);
    }
}

void PlaytestLog::frame(const Room& room, std::uint8_t actions) noexcept {
    auto& out=*impl_;
    if (!out.file) return;
    Packet p;
    out.begin(p,Kind::frame,room.tick());
    const auto& enemies=room.hollows();
    const auto& projectiles=room.projectiles();
    const auto& events=room.events();
    const auto limit = std::min(events.size(), max_events);
    std::size_t saved=0;
    for (std::size_t i=0; i<limit; ++i)
        if (events[i].size()<std::tuple_size_v<Name>) ++saved;
    const auto mode=room.mode();
    p.add(Frame{room.hero(),room.facing(),room.climbing(),mode=="play"?"play":mode=="dying"?"dying":"gameover",
                room.weapon_pickups().empty() ? nullptr : room.active_weapon().data(),
                room.spare_weapon().empty() ? nullptr : room.spare_weapon().data(),
                room.score(),room.lives(),room.hit_stop(),actions,enemies.size(),projectiles.size(),events.size(),saved});
    for (std::size_t i=0; i<std::min(enemies.size(),max_enemies); ++i) p.add(enemies[i]);
    for (std::size_t i=0; i<std::min(projectiles.size(),max_projectiles); ++i) p.add(projectiles[i]);
    for (std::size_t i=0; i<limit; ++i) {
        const auto e=events[i];
        Name name{};
        if (e.size()>=name.size()) continue;
        if (!e.empty()) std::memcpy(name.data(),e.data(),e.size());
        p.add(name);
    }
    if (enemies.size()>max_enemies || projectiles.size()>max_projectiles || saved<events.size()) ++out.truncated;
    out.send(p);
}

} // namespace ngp
