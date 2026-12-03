#pragma once

#include <SDL3/SDL.h>
#include "ngp/room.hpp"

namespace ngp::host {

inline constexpr int hud_height = 30, foot_height = 38, tile_size = 16;

inline void draw(SDL_Renderer* r, const Room& room, bool paused) {
    auto ink = [r](Uint32 rgb) {
        SDL_SetRenderDrawColor(r, (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255);
    };
    auto box = [r, &ink](int x, int y, int w, int h, Uint32 colour) {
        ink(colour);
        const SDL_FRect rect{float(x), float(y), float(w), float(h)};
        SDL_RenderFillRect(r, &rect);
    };
    const int width = room.columns() * tile_size, floor = hud_height + room.rows() * tile_size;
    ink(0x121b31); SDL_RenderClear(r);
    // Moonlit arches belong to the renderer. Only the marked stone tiles collide.
    for (int i = 0; i < 53; ++i) box((i*97+11)%width, hud_height+(i*29+7)%68, 1 + (i%2), 1, 0x7f97a8);
    box(width-112, hud_height+15, 20, 20, 0xf0cd91);
    box(width-108, hud_height+12, 12, 26, 0xf0cd91);
    for (int x = 28; x < width; x += 74) {
        box(x, hud_height+95, 10, floor-hud_height-95, 0x25334a);
        box(x+10, hud_height+86, 8, 15, 0x25334a);
        box(x+18, hud_height+80, 14, 11, 0x25334a);
        box(x+32, hud_height+76, 20, 9, 0x25334a);
        box(x+52, hud_height+80, 14, 11, 0x25334a);
        box(x+66, hud_height+86, 8, 15, 0x25334a);
    }
    for (int row = 0; row < room.rows(); ++row) for (int col = 0; col < room.columns(); ++col) {
        const int x = col*tile_size, y = hud_height + row*tile_size;
        switch (room.tile(col,row)) {
        case '#':
            box(x,y,16,16,0x354158); box(x,y,15,2,0x7e8890);
            box(x+((row&1)?3:10),y+9,4,1,0x49556b); break;
        case '=': box(x,y,16,4,0xab9975); box(x+1,y+4,14,2,0x695a4d); break;
        case 'H':
            box(x+3,y,2,16,0x846d55); box(x+11,y,2,16,0x846d55);
            box(x+3,y+1,10,2,0xb69569); box(x+3,y+9,10,2,0xb69569); break;
        }
    }
    const auto& hero = room.hero();
    const int facing = room.facing();
    const int x = hero.x/256, y = hud_height+hero.y/256;
    box(x+(facing>0?-3:5),y+7,10,20,0xa5444b); box(x+2,y,9,10,0xddd2b0);
    box(x+(facing>0?6:1),y+5,6,2,0x2a3244); box(x+2,y+10,8,12,0xc0a270);
    box(x+1,y+21,4,11,0xd4cbb2); box(x+8,y+22,4,10,0xd4cbb2);
    for (const auto& s : room.spears()) {
        const int sx = s.x/256, sy = hud_height+s.y/256;
        box(sx,sy+1,16,2,0xb78a56); box(sx+(s.direction>0?12:0),sy,4,3,s.stuck?0xffc97c:0xe9f3e8);
    }
    box(0,0,width,hud_height,0x111726); box(0,floor,width,foot_height,0x111726);
    ink(0xffdda2); SDL_RenderDebugText(r,12,10,"NO GOBLINS PLEASE  /  THE CLOISTER");
    ink(0xe4ddca); SDL_RenderDebugText(r,12,float(floor+5),"Move: arrows / A D    Jump: Space / Z    Spear: J / X    Both: C");
    ink(0xb7c5cf); SDL_RenderDebugText(r,12,float(floor+20),"Pad: stick + south / west    R: restart    P: pause");
    if (paused) {
        box(width/2-64,(floor+hud_height)/2-12,128,24,0x111726);
        ink(0xffdda2); SDL_RenderDebugText(r,float(width/2-24),float((floor+hud_height)/2-4),"PAUSED");
    }
}
}
