#pragma once

#include <SDL3/SDL.h>
#include "ngp/room.hpp"
#include <algorithm>
#include <cstdio>

namespace ngp::host {

inline constexpr int hud_height = 36, foot_height = 62, tile_size = 16;
inline int width(const Room& room) { return std::max(384, room.columns() * tile_size); }
inline int height(const Room& room) { return hud_height + room.rows() * tile_size + foot_height; }

inline void draw(SDL_Renderer* r, const Room& room, const char* title, bool paused, bool defeated) {
    auto ink = [r](Uint32 rgb) {
        SDL_SetRenderDrawColor(r, (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255);
    };
    auto box = [r, &ink](int x, int y, int w, int h, Uint32 colour) {
        ink(colour);
        const SDL_FRect rect{float(x), float(y), float(w), float(h)};
        SDL_RenderFillRect(r, &rect);
    };
    auto text = [r, &ink](int x, int y, Uint32 colour, const char* s) {
        ink(colour); SDL_RenderDebugText(r, float(x), float(y), s);
    };

    const int view_w = width(room), map_w = room.columns() * tile_size;
    const int left = (view_w - map_w) / 2, floor = hud_height + room.rows() * tile_size;
    ink(0x121b31); SDL_RenderClear(r);
    // Moonlit arches belong to the renderer. Only the marked stone tiles collide.
    for (int i = 0; i < 53; ++i) box((i*97+11)%view_w,hud_height+(i*29+7)%68,1+(i%2),1,0x7f97a8);
    const int moon = left + map_w * 3 / 4;
    box(moon,hud_height+15,20,20,0xf0cd91);
    box(moon+4,hud_height+12,12,26,0xf0cd91);
    for (int x = 28; x < view_w; x += 74) {
        box(x,hud_height+95,10,floor-hud_height-95,0x25334a);
        box(x+10,hud_height+86,8,15,0x25334a);
        box(x+18,hud_height+80,14,11,0x25334a);
        box(x+32,hud_height+76,20,9,0x25334a);
        box(x+52,hud_height+80,14,11,0x25334a);
        box(x+66,hud_height+86,8,15,0x25334a);
    }
    for (int row = 0; row < room.rows(); ++row) for (int col = 0; col < room.columns(); ++col) {
        const int x = left+col*tile_size, y = hud_height+row*tile_size;
        // Darken the open pit beneath the banks so the backdrop cannot read as a platform.
        if (row >= room.rows()-2 && room.tile(col,room.rows()-1) == '.')
            box(x,y,tile_size,tile_size,0x0b1020);
        switch (room.tile(col,row)) {
        case '#':
            box(x,y,16,16,0x354158); box(x,y,15,2,room.tile(col,row-1) == '#' ? 0x7e8890 : 0xb9b5a2);
            box(x+((row&1)?3:10),y+9,4,1,0x49556b); break;
        case '=': box(x,y,16,4,0xab9975); box(x+1,y+4,14,2,0x695a4d); break;
        case 'H':
            box(x+3,y,2,16,0x846d55); box(x+11,y,2,16,0x846d55);
            box(x+3,y+1,10,2,0xb69569); box(x+3,y+9,10,2,0xb69569); break;
        }
    }
    for (const auto& pickup : room.weapon_pickups()) {
        if (pickup.taken) continue;
        const int x = left+pickup.x/256, y = hud_height+pickup.y/256;
        // A fan of steel blades with brass hilts marks the throwing knives.
        box(x,y,12,12,0x24364d);
        for (int i = 0; i < 6; ++i) {
            box(x+1+i,y+2+i,2,2,0xbcdfeb); box(x+10-i,y+2+i,2,2,0xbcdfeb);
        }
        box(x+5,y,2,8,0xeafaff); box(x+3,y+8,6,2,0xe1aa5d);
        box(x+5,y+10,2,2,0xaf7950);
    }
    for (const auto& hollow : room.hollows()) {
        const int x = left+hollow.x/256, ground = hud_height+hollow.y/256+RoomHollow::height/256;
        // A mound marks a spawn; the eyes appear when the spear can hit.
        if (hollow.rise_ticks > 20) {
            box(x-1,ground-3,14,3,0x73454b); box(x+3,ground-5,6,2,0xb36a55);
            continue;
        }
        const int h = 28-hollow.rise_ticks;
        const int top = ground-h;
        box(x+2,top,9,7,0xb4bf89); box(x+(hollow.direction>0?7:2),top+2,3,2,0xfbae76);
        box(x+1,top+7,11,std::min(h-7,13),0x6a795c);
        if (h > 14) box(x+(hollow.direction>0?8:-2),top+9,6,3,0xb4bf89);
        if (h > 20) {
            box(x+1,top+20,4,h-20,0x4a584f); box(x+8,top+20,4,h-20,0x4a584f);
        }
    }
    const auto& hero = room.hero();
    const int facing = room.facing(), x = left+hero.x/256, y = hud_height+hero.y/256;
    const bool flash = hero.invuln > 0 && (hero.invuln / 5) % 2;
    // Scale the placeholder to the current hitbox so its feet always meet the floor or rung.
    const int hero_height = hero.body_height / 256;
    auto sprite = [&](int dx, int dy, int w, int h, Uint32 colour) {
        const int top = dy * hero_height / 32, bottom = (dy + h) * hero_height / 32;
        box(x+dx,y+top,w,bottom-top,colour);
    };
    sprite(facing>0?-3:5,7,10,20,flash?0xeedabc:0xa5444b);
    sprite(2,0,9,10,hero.armour?0xddd2b0:0xc68973);
    sprite(2,10,8,12,hero.armour?0xc0a270:0x9b655c);
    if (room.climbing()) {
        // Hands and boots alternate with distance climbed and stay still when resting.
        const bool right_high = ((hero.y / (6*256)) & 1) != 0;
        sprite(-1,right_high?12:5,4,5,0xd4cbb2); sprite(9,right_high?5:12,4,5,0xd4cbb2);
        sprite(1,21,4,right_high?11:7,0xd4cbb2); sprite(8,21,4,right_high?7:11,0xd4cbb2);
    } else {
        sprite(facing>0?6:1,5,6,2,0x2a3244);
        sprite(1,21,4,11,0xd4cbb2); sprite(8,22,4,10,0xd4cbb2);
    }
    for (const auto& s : room.projectiles()) {
        const int sx = left+s.x/256, sy = hud_height+s.y/256;
        if (s.knife) {
            const int w = s.body_width()/256;
            box(sx,sy+1,w,1,0xeafaff);
            box(sx+(s.direction>0?3:2),sy,w-5,3,0xb3d9ea);
            box(sx+(s.direction>0?1:w-3),sy,2,3,0xe1aa5d);
        } else {
            box(sx,sy+1,16,2,0xb78a56); box(sx+(s.direction>0?12:0),sy,4,3,s.stuck?0xffc97c:0xe9f3e8);
        }
    }
    box(0,0,view_w,hud_height,0x111726); box(0,floor,view_w,foot_height,0x111726);
    text(10,6,0xffdda2,title);
    if (room.has_encounter()) {
        char status[48];
        std::snprintf(status,sizeof status,"SCORE %lld",static_cast<long long>(room.score()));
        text(view_w-112,6,0xffdda2,status);
        std::snprintf(status,sizeof status,"LIVES %lld   ARMOUR %d",static_cast<long long>(room.lives()),hero.armour);
        text(10,21,0xc0cebf,status);
        if (!room.weapon_pickups().empty()) {
            const char* active = room.active_weapon() == "knives" ? "KNIVES" : "SPEAR";
            const char* spare = room.spare_weapon().empty() ? "--" : room.spare_weapon() == "knives" ? "KNIVES" : "SPEAR";
            std::snprintf(status,sizeof status,"HAND %s   SPARE %s",active,spare);
            text(184,21,0xc3e6ee,status);
        }
        if (room.mode() == "dying") text(view_w-134,21,0xee917b,"FALLEN");
        else if (defeated) text(view_w-134,21,0xffdda2,"HOLLOW DEFEATED");
        else if (hero.invuln) text(view_w-134,21,0xee917b,"ARMOUR LOST");
    } else text(10,21,0xc0cebf,"Try a running jump and throw.");
    text(10,floor+5,0xe4ddca,"Move A/D   Climb W/S   Jump Space   Throw J");
    text(10,floor+19,0xb7c5cf,"1 Hollow  2 Cloister  3 Gap  4 Ledge  5 Ladder");
    text(10,floor+33,0xb7c5cf,room.weapon_pickups().empty()
        ? "6 Knives  T/LB Ladder  L/RB Ledge  R Reset"
        : "6 Knives  T/LB Knives  L/RB Ledge  R Reset");
    text(10,floor+47,0xb7c5cf,"C Jump+throw  K/Y Swap  P Pause  Back Rooms");
    if (paused || room.mode() == "gameover") {
        const bool over = room.mode() == "gameover";
        box(view_w/2-104,(floor+hud_height)/2-12,208,24,0x111726);
        text(view_w/2-(over?88:24),(floor+hud_height)/2-4,0xffdda2,
             over?"GAME OVER  R OR START":"PAUSED");
    }
}
}
