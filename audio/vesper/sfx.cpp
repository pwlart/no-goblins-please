// Original one-shots for the Vesper Crossing. Every layer starts with a MAM voice.
// Coordinates are milliseconds and Hz; the bank is dry mono for placement by the game.
#include "instruments/clap/ClapSynth.hpp"
#include "instruments/kick/KickSynth.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <iostream>
#include <numbers>
#include <string_view>
#include <utility>
#include <vector>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

namespace {
constexpr int rate = 48000;
constexpr double pi = std::numbers::pi_v<double>;
int frames(double ms) { return static_cast<int>(std::lround(ms * rate / 1000.0)); }

struct Cue {
    std::vector<double> samples;
    uint32_t seed;
    Cue(int lengthMs, uint32_t root) : samples(frames(lengthMs)), seed(root) {}

    // MAM's kick envelope doubles as a swept resonator. From == to rings at a fixed pitch.
    void ring(double at, float from, float to, float glide, float decay, float gain) {
        KickSynth voice({.startFreqHz=from,.endFreqHz=to,.pitchDecayMs=glide,
                         .ampDecayMs=decay,.gain=gain}, rate);
        const int start = frames(at);
        for (int i = start; i < static_cast<int>(samples.size()); ++i) {
            samples[i] += voice.process() * std::min(1.0, (i - start) / 26.0);
        }
    }

    // Shape a freshly seeded MAM clap into friction. A state-variable bandpass
    // rejects the source's DC and sweeps its centre logarithmically between formants.
    void air(double at, float from, float to, float sweep, float attack,
             float decay, float q, float gain, float flutterHz = 0) {
        ClapSynth voice({.ampDecayMs=decay,.gain=1}, rate);
        voice.setRandomSeed(++seed);
        voice.trigger();
        const int start=frames(at);
        double ic1=0, ic2=0;
        for (int i=start; i < static_cast<int>(samples.size()); ++i) {
            const double ms=(i-start)*1000.0/rate;
            const double g=std::tan(pi*from*std::pow(to/from, std::min(1., ms/sweep))/rate);
            const double k=1./q;
            const double input=voice.process(), v3=input-ic2;
            const double band=(ic1+g*v3)/(1+g*(g+k)), low=ic2+g*band;
            ic1=2*band-ic1; ic2=2*low-ic2;
            const double pulse=flutterHz>0 ? .70+.30*std::cos(2*pi*flutterHz*ms/1000) : 1;
            const double onset=std::min(1.,ms/attack);
            samples[i] += gain * band * k * onset * pulse;
        }
    }

    // A single, quiet reflection as heard from the facing stonework.
    void reflect(double ms, double gain) {
        const int delay=frames(ms);
        for (int i=static_cast<int>(samples.size())-1; i>=delay; --i) samples[i]+=gain*samples[i-delay];
    }
};

void step(Cue& c) {
    // The heel carries the descent from the original MAM landing patch.
    c.ring(0,176,74,19,23,.46); c.air(0,1850,740,42,1.0,13,.85,.85);
    c.ring(13,520,260,5,8,.13); c.air(27,2450,1200,49,5,20,.75,.66);
}

void knife(Cue& c) {
    c.air(0,1850,6100,48,13,39,1.8,1.20,27);
    c.air(32,5300,1450,94,5,27,1.15,.85);
    c.ring(19,3140,2710,8,11,.090); c.ring(20,4610,4080,5,7,.055);
}

void spear(Cue& c) {
    c.ring(0,520,196,11,18,.20); c.ring(2,894,623,8,9,.09);
    c.air(0,780,2580,66,8,71,.95,1.55);
    c.air(54,2450,420,149,10,57,1.65,1.25,18);
    c.ring(33,1120,706,21,24,.055);
}

void toss(Cue& c) {
    // Latch, weighted shell turning, then the softer air of the lob.
    c.ring(0,1930,1255,5,9,.20); c.ring(8,3270,2470,6,13,.11);
    c.ring(28,384,215,16,30,.25); c.air(3,4100,2100,36,.9,11,.95,.73);
    c.air(34,1250,680,103,23,47,1.2,1.45);
}

void moth(Cue& c) {
    c.air(0,4100,1660,56,1,25,.75,1.6); c.air(20,2900,750,93,4,43,1.4,.85,37);
    c.ring(4,2020,1600,12,23,.13); c.ring(16,3540,3070,12,35,.09);
    c.ring(34,4630,4250,13,25,.047); c.reflect(29,.13);
}

void censer(Cue& c) {
    c.air(0,2750,970,70,.8,27,1.0,1.5);
    c.ring(1,269,249,18,89,.29); c.ring(0,699,687,11,141,.30);
    c.ring(2,972,954,16,106,.18); c.ring(0,1700,1686,9,65,.14);
    c.ring(26,2570,2477,11,36,.07); c.reflect(48,.17);
}

void blast(Cue& c) {
    // The low body is supported by a shorter midrange crack for small speakers.
    c.ring(2,148,48,30,137,.78); c.ring(1,320,121,18,78,.32);
    c.air(0,3100,730,88,.8,54,.63,2.1); c.air(9,1150,210,393,7,160,.91,2.8);
    c.air(49,740,130,320,12,144,.68,2.6,13);
    c.air(86,1900,530,68,1.2,31,1.0,.62); c.ring(104,121,54,30,76,.18);
    c.reflect(77,.16); c.reflect(151,.09);
}

void scarab(Cue& c) {
    c.ring(0,407,144,14,39,.33); c.air(0,2260,620,66,.8,31,.70,1.50);
    c.ring(10,1021,779,13,30,.19); c.ring(29,1830,1490,9,31,.11);
    c.air(56,1980,780,82,2,37,1.55,.97,24); c.ring(68,490,325,15,29,.12);
}

void chip(Cue& c) {
    c.air(0,3250,1550,33,.6,9,.72,1.45);
    c.ring(0,1890,1520,4,8,.19); c.ring(0,3210,3010,3,7,.09);
    c.ring(25,1140,1080,6,10,.067); c.air(27,2200,1150,20,.6,7,1.0,.29);
}

void bell(Cue& c) {
    // Chime tuned to D. The slightly beating prime and short upper partials turn to a soft hum.
    c.ring(0,294,294,1,337,.26); c.ring(1,587.3,587.3,1,322,.28);
    c.ring(3,590.2,590.2,1,246,.13); c.ring(0,698,698,1,207,.17);
    c.ring(0,1177,1177,1,151,.21); c.ring(0,1794,1794,1,78,.11);
    c.air(0,2900,1850,26,1,9,1.6,.33); c.reflect(66,.14); c.reflect(119,.07);
}

void lantern(Cue& c) {
    // Three loose links with unequal masses.
    c.ring(0,1470,1431,9,20,.16); c.ring(1,3540,3520,6,18,.095);
    c.ring(42,2070,2020,7,27,.22); c.ring(43,3020,3016,10,20,.08);
    c.ring(96,1163,1140,9,33,.11); c.air(0,2370,1150,81,12,33,.84,.35);
}

void wake(Cue& c) {
    c.air(0,380,1640,139,47,90,1.55,.86,15);
    c.ring(28,214,386,102,77,.105); c.ring(37,441,704,101,64,.050);
    c.air(93,1870,640,113,6,40,1.2,.33);
}

void croak(Cue& c) {
    // Two pulses of a resonant throat sac. The upper partials carry its pitch on small speakers.
    auto throat=[&](double at,float pitch,float gain) {
        for(const auto [harmonic,weight]:std::array<std::pair<int,float>,5>{{
            {1,.42f},{2,.25f},{3,.39f},{5,.18f},{8,.08f}}}) {
            c.ring(at,pitch*harmonic,pitch*.68f*harmonic,44,43,gain*weight);
        }
        c.air(at,1280,490,93,7,30,1.3,gain*.88,33);
    };
    throat(0,177,.79); throat(160,160,1);
    // Flutter slows as the second call trails off.
    for(size_t i=0;i<c.samples.size();++i) {
        const double t=double(i)/rate, since=t<.16?t:t-.16;
        const double pulse=.67+.33*std::cos(2*pi*(27*since+1.6*(1-std::exp(-since*10))));
        c.samples[i]*=pulse*std::min(1.,since/.006);
    }
    c.reflect(32,.075);
}

void crackle(Cue& c) {
    // The Godot torch has a low fire bed and dry pops. Leave space around the
    // individual snaps so a single ember reads quietly beneath the score.
    c.air(0,840,510,135,6,74,.86,.095);
    c.air(13,3700,1340,9,.6,3.8,.72,1.35);
    c.air(89,2590,1060,13,.7,5.4,.82,1.04);
    c.air(105,4610,2430,9,.65,2.7,.74,.36);
    c.air(159,1800,720,19,1.7,9,.97,.15);
}

struct Recipe { std::string_view id; int ms; double peak; void (*paint)(Cue&); };
constexpr std::array recipes {
    Recipe{"step-stone",174,.32,step}, Recipe{"throw-knife",182,.50,knife},
    Recipe{"throw-spear",335,.53,spear}, Recipe{"throw-grenade",248,.46,toss},
    Recipe{"hit-moth",302,.50,moth}, Recipe{"hit-censer",684,.59,censer},
    Recipe{"blast-grenade",1130,.76,blast}, Recipe{"break-scarab",425,.55,scarab},
    Recipe{"debris-stone",123,.34,chip}, Recipe{"bell-greeting",1630,.48,bell},
    Recipe{"lantern-lift",333,.37,lantern}, Recipe{"enemy-wake",408,.33,wake},
    Recipe{"toad-windup",432,.53,croak}, Recipe{"torch-crackle",228,.30,crackle}
};
}

int main(int argc, char** argv) {
    if(argc==2 && std::string_view(argv[1])=="--list") {
        for(const auto& r:recipes) std::cout << r.id << '\n';
        return 0;
    }
    const auto it=std::find_if(recipes.begin(),recipes.end(),[&](const Recipe& r) {
        return argc==2 && r.id==argv[1];
    });
    if(it==recipes.end()) { std::cerr << "Use --list or one cue ID.\n"; return 2; }
#ifdef _WIN32
    _setmode(_fileno(stdout),_O_BINARY);
#endif
    Cue cue(it->ms,mam::random::deriveNodeSeed(20261210,"vesper",it->id));
    it->paint(cue);
    // Remove residual DC, round the cut and leave one millisecond of digital silence.
    double previous=0, high=0, peak=0;
    const double retain=std::exp(-2*pi*22/rate);
    for(size_t i=0;i<cue.samples.size();++i) {
        const double x=cue.samples[i];
        high=retain*(high+x-previous); previous=x;
        const double remaining=double(cue.samples.size()-i)/48.;
        const double fade=std::clamp((remaining-1)/14.,0.,1.);
        const double start=std::min(1.,double(i)/24.);
        cue.samples[i]=high*start*fade*fade;
        peak=std::max(peak,std::abs(cue.samples[i]));
    }
    if(!std::isfinite(peak) || peak<1e-8) return 1;
    for(double sample:cue.samples) {
        const auto pcm=static_cast<uint16_t>(std::lround(32767 * it->peak * sample / peak));
        std::cout.put(static_cast<char>(pcm & 255)); std::cout.put(static_cast<char>(pcm >> 8));
    }
    return std::cout ? 0 : 1;
}
