// Offline score for the two concept loops. All sounding voices come from MAM.
#include "instruments/clap/ClapSynth.hpp"
#include "instruments/kick/KickSynth.hpp"
#include "io/NativeAudio.hpp"
#include "live/PolySynth.hpp"

#include <array>
#include <cmath>
#include <exception>
#include <iostream>
#include <iterator>
#include <string_view>
#include <vector>

namespace {
constexpr int rate = 48000;
using Patch = mam::live::PolySynthParameters;
const Patch bell{.waveform=3, .cutoffHz=2800, .attackMs=3, .decayMs=310, .sustain=0.12f, .releaseMs=550};
const Patch pipe{.waveform=1, .cutoffHz=560, .resonance=0.1f, .envelopeMod=0.08f, .attackMs=75, .decayMs=240, .sustain=0.70f, .releaseMs=280};
const Patch pluck{.waveform=2, .cutoffHz=1800, .attackMs=4, .decayMs=115, .sustain=0.16f, .releaseMs=125};
const Patch bass{.waveform=2, .cutoffHz=720, .attackMs=9, .decayMs=130, .sustain=0.62f, .releaseMs=75};
const Patch reed{.waveform=1, .cutoffHz=820, .resonance=0.15f, .envelopeMod=0.18f, .attackMs=13, .decayMs=120, .sustain=0.53f, .releaseMs=92};

struct Loop {
    double eighthSeconds;
    int frames;
    std::vector<float> stereo;

    Loop(int eighths, double secondsPerEighth)
        : eighthSeconds(secondsPerEighth), frames(std::lround(eighths * secondsPerEighth * rate)),
          stereo(2 * frames, 0.0f) {}

    // Place each note and its natural release on the circular timeline.
    template<class NextSample>
    void mix(double when, int count, float gain, float pan, NextSample next) {
        int pos = std::lround(when * eighthSeconds * rate) % frames;
        const float left = gain * std::sqrt(1.0f - pan);
        const float right = gain * std::sqrt(pan);
        for (int i = 0; i < count; ++i) {
            const float sample = next(i);
            stereo[2 * pos] += sample * left;
            stereo[2 * pos + 1] += sample * right;
            if (++pos == frames) pos = 0;
        }
    }

    void note(const Patch& patch, double when, double gate, int midi, int velocity,
              float gain, float pan) {
        mam::live::PolySynth voice(rate);
        voice.setParameters(patch);
        voice.noteOn(midi, velocity);
        const int held = std::lround(gate * eighthSeconds * rate);
        const int tail = std::ceil(patch.releaseMs * 0.001 * rate) + 2;
        mix(when, held + tail, gain, pan, [&](int i) {
            if (i == held) voice.noteOff(midi);
            return voice.process();
        });
    }
};

// Each melody cell is one eighth note. MIDI 60 is middle C, 0 rests, -1 ties.
constexpr int tie = -1;
template<std::size_t N, class Play>
void phrase(const std::array<int, N>& cells, double start, Play play) {
    for (std::size_t i = 0; i < N; ++i) {
        if (cells[i] <= 0) continue;
        std::size_t end = i + 1;
        while (end < N && cells[end] == tie) ++end;
        play(start + i, (end - i) * 0.87, cells[i]);
    }
}

// Bass note, close-position organ voicing, and the six eighths in the bell part.
struct AbbeyBar { int root; std::array<int, 3> chord; std::array<int, 6> tune; };
constexpr AbbeyBar abbey[] = {
    {38, {53,57,64}, {74,tie,0,77,76,69}},   // D minor, with the ninth in the pipes
    {38, {55,60,64}, {0,0,72,tie,tie,0}},
    {34, {53,57,62}, {69,tie,0,65,69,72}},
    {33, {52,55,62}, {71,tie,69,tie,0,0}},
    {41, {53,57,62}, {74,tie,0,77,76,81}},
    {43, {53,58,62}, {79,tie,tie,0,74,70}},
    {40, {55,58,62}, {76,tie,74,0,70,tie}},
    {33, {55,61,64}, {73,tie,tie,0,0,0}},
    {34, {53,57,62}, {0,0,77,81,tie,79}},
    {33, {53,60,65}, {77,tie,tie,76,72,0}},
    {43, {53,58,65}, {74,77,76,0,70,tie}},
    {41, {53,57,64}, {69,tie,tie,0,0,0}},
    {39, {55,58,62}, {79,tie,77,74,tie,0}},
    {34, {55,58,62}, {70,74,77,76,tie,0}},
    {33, {52,57,62}, {74,tie,69,0,64,tie}},
    {33, {52,55,61}, {73,tie,0,69,tie,0}},
};

Loop monastery() {
    constexpr int bars = std::size(abbey);
    Loop loop(bars * 6, 60.0 / (64 * 3));  // 6/8, dotted quarter = 64
    for (int bar = 0; bar < bars; ++bar) {
        const auto& [root, chord, tune] = abbey[bar];
        const double start = 6 * bar;
        loop.note(bass, start, 5.1, root, 80, 0.88f, 0.5f);
        for (int i = 0; i < 3; ++i)
            loop.note(pipe, start + 0.12 * i, 4.9, chord[i], 66, 0.34f, 0.24f + 0.26f * i);
        // Enter on the weaker eighths. Leave the end of each phrase open.
        if (bar % 4 != 3) {
            loop.note(pluck, start + 2, 0.46, chord[0] + 12, 68, 0.48f, 0.29f);
            loop.note(pluck, start + 4.5, 0.55, chord[2] + 12, 55, 0.42f, 0.70f);
        }
        phrase(tune, start, [&](double when, double gate, int pitch) {
            loop.note(bell, when, gate, pitch, 94, 1.0f, 0.44f);
            loop.note(bell, when, 0.16, pitch + 19, 54, 0.27f, 0.34f); // bell strike
            loop.note(bell, when + 1.5, gate, pitch, 52, 0.35f, 0.77f); // cloister echo
        });
    }
    return loop;
}

struct BridgeBar { int root, lower, upper; std::array<int, 8> tune; };
constexpr BridgeBar crossing[] = {
    {38,53,57, {0,62,0,65,64,tie,57,0}},      // The abbey's D–F–E–A, displaced
    {38,53,60, {0,0,69,tie,67,65,0,64}},
    {34,50,57, {62,tie,0,65,69,tie,72,0}},
    {33,49,55, {0,73,0,69,64,tie,0,0}},
    {38,53,57, {0,74,0,77,76,tie,69,0}},
    {41,53,60, {0,0,72,tie,69,67,65,0}},
    {43,55,58, {67,tie,70,74,0,70,67,0}},
    {33,49,55, {64,0,67,0,73,tie,0,0}},
    {34,53,57, {77,tie,0,74,69,tie,0,65}},
    {36,52,55, {76,tie,0,72,67,0,64,0}},
    {38,53,57, {74,0,77,76,69,tie,0,65}},
    {41,53,60, {72,tie,tie,0,69,67,0,0}},
    {43,55,58, {0,67,70,74,77,tie,74,0}},
    {34,50,57, {0,74,0,69,65,0,62,0}},
    {33,50,57, {64,tie,0,69,74,tie,0,69}},
    {33,49,55, {73,tie,0,67,64,0,61,0}},
};

void drum(Loop& loop, double when, float strength) {
    KickParams p;
    p.startFreqHz = 132;
    p.endFreqHz = 48;
    p.pitchDecayMs = 24;
    p.ampDecayMs = 45;
    KickSynth skin(p, rate);
    skin.trigger(strength);
    loop.mix(when, rate / 2, 0.26f, 0.50f, [&](int) { return skin.process(); });
}

void rattle(Loop& loop, double when, int seed, float decayMs, float gain, float pan) {
    ClapSynth noise(ClapParams{.ampDecayMs=decayMs}, rate);
    noise.setRandomSeed(seed);
    float low = 0;
    loop.mix(when, std::ceil(decayMs * 0.011 * rate), gain, pan, [&](int) {
        const float s = noise.process();
        low += 0.10f * (s - low);
        return s - low;
    });
}

Loop bridge() {
    constexpr int bars = std::size(crossing);
    Loop loop(bars * 8, 60.0 / (144 * 2));  // 4/4, quarter = 144
    for (int bar = 0; bar < bars; ++bar) {
        const auto& [root, lower, upper, tune] = crossing[bar];
        const double start = 8 * bar;
        for (double step : {0.0, 1.5, 3.0, 4.0, 5.5, 7.0}) {
            if (bar % 4 == 3 && step > 5.5) continue;
            const int pitch = root + ((step == 3 || step == 7) ? 7 : 0);
            loop.note(bass, start + step, step == 0 ? 1.15 : 0.58, pitch, 100, 1.22f, 0.49f);
        }
        for (int step : {1, 3, 5, 7}) {
            const int pitch = step == 3 || step == 7 ? upper : lower;
            loop.note(pluck, start + step, 0.36, pitch + 12, 72, 0.72f, 0.73f);
        }
        drum(loop, start, 0.92f);
        drum(loop, start + (bar % 2 ? 4.5 : 4), 0.74f);
        for (int beat : {2, 6})
            rattle(loop, start + beat, 5100 + bar * 8 + beat, 43, 0.13f, 0.4f);
        for (int step : {1, 3, 5, 7})
            rattle(loop, start + step, 8200 + bar * 8 + step, 12, 0.058f, 0.70f);
        if (bar == 7 || bar == 15)
            rattle(loop, start + 7.5, 9800 + bar, 20, 0.10f, 0.32f);
        phrase(tune, start, [&](double when, double gate, int pitch) {
            loop.note(reed, when, gate, pitch, 90, 0.95f, 0.41f);
            if (bar >= 8 && bar <= 13)
                loop.note(bell, when + 1.5, gate * 0.6, pitch + 12, 58, 0.35f, 0.78f);
        });
    }
    return loop;
}
} // namespace

int main(int argc, char** argv) {
    if (argc != 3 || (std::string_view(argv[1]) != "monastery" && std::string_view(argv[1]) != "bridge")) {
        std::cerr << "Usage: score monastery|bridge NEW-FILE.wav\n";
        return 1;
    }
    try {
        const auto loop = std::string_view(argv[1]) == "monastery" ? monastery() : bridge();
        mam::FloatWaveWriter output(argv[2], rate, 2);
        output.append(loop.stereo);
        output.close();
    } catch (const std::exception& e) {
        std::cerr << e.what() << '\n';
        return 1;
    }
}
