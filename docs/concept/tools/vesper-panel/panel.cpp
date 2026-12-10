// The drawer has its own WebGL context. It shares only numeric settings with the scene.
#include <GLES2/gl2.h>
#include <emscripten/html5_webgl.h>
#include "imgui.h"
#include "backends/imgui_impl_opengl3.h"
#include <algorithm>
#include <cmath>

namespace {
EMSCRIPTEN_WEBGL_CONTEXT_HANDLE context;
float density, orbit;
int decals;
float bounds[3][4];
int selected = 0;
bool keyboardFocus = false;
float pointerY;
constexpr const char* labels[]{"Star density", "Orbital drift", "Impact decal limit"};
void colour(ImGuiCol id, float r, float g, float b) {
    ImGui::GetStyle().Colors[id] = ImVec4(r,g,b,1);
}
}

extern "C" {
int panel_init() {
    EmscriptenWebGLContextAttributes attrs;
    emscripten_webgl_init_context_attributes(&attrs);
    attrs.alpha=false; attrs.antialias=false; attrs.depth=false; attrs.stencil=false;
    attrs.majorVersion=1; attrs.minorVersion=0;
    context=emscripten_webgl_create_context("[data-vesper-imgui]", &attrs);
    if(context<=0 || emscripten_webgl_make_context_current(context)!=EMSCRIPTEN_RESULT_SUCCESS) return 0;
    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    auto& io=ImGui::GetIO();
    io.IniFilename=nullptr; io.LogFilename=nullptr;
    io.BackendPlatformName="vesper-offline";
    io.ConfigInputTrickleEventQueue=false;
    if(!ImGui_ImplOpenGL3_Init("#version 100")) return 0;
    auto& style=ImGui::GetStyle();
    style.WindowBorderSize=0; style.WindowPadding={14,8}; style.FramePadding={6,5};
    style.FrameRounding=3; style.GrabRounding=2; style.GrabMinSize=14;
    colour(ImGuiCol_WindowBg,.063f,.096f,.11f);
    colour(ImGuiCol_Text,.85f,.91f,.86f);
    colour(ImGuiCol_FrameBg,.14f,.22f,.24f);
    colour(ImGuiCol_FrameBgHovered,.20f,.30f,.32f);
    colour(ImGuiCol_FrameBgActive,.22f,.36f,.36f);
    colour(ImGuiCol_SliderGrab,.38f,.62f,.58f);
    colour(ImGuiCol_SliderGrabActive,.63f,.94f,.84f);
    return 1;
}
void panel_set(float d,float o,int n) {density=d*100; orbit=o*100; decals=n;}
float panel_value(int row) {return row==0 ? density*.01f : row==1 ? orbit*.01f : float(decals);}
float panel_bound(int row,int component) {return bounds[row][component];}
void panel_move(float x,float y) {pointerY=y;ImGui::GetIO().AddMousePosEvent(x,y);}
void panel_press(int down) {
    if(down) {
        keyboardFocus=false;
        for(int i=0;i<3;i++) if(pointerY>=bounds[i][1] && pointerY<=bounds[i][3]) selected=i;
    }
    ImGui::GetIO().AddMouseButtonEvent(0,down!=0);
}
// One canvas tab stop. Up/down choose a row, left/right adjust it in stable increments.
int panel_key(int key) {
    keyboardFocus=true;
    if(key==0) selected=std::max(0,selected-1);
    else if(key==1) selected=std::min(2,selected+1);
    else {
        const float hi=selected==2?96:100;
        float value=selected==0?density:selected==1?orbit:float(decals);
        float next=key==4?0:key==5?hi:std::clamp(std::round(value)+(key==3?1.f:-1.f),0.f,hi);
        if(selected==0) density=next; else if(selected==1) orbit=next; else decals=int(next);
        return value!=next;
    }
    return 0;
}
void panel_focus(int state) {keyboardFocus=(state!=0);ImGui::GetIO().AddFocusEvent(state!=0);}
int panel_frame(float w,float h,float sx,float sy) {
    emscripten_webgl_make_context_current(context);
    auto& io=ImGui::GetIO(); io.DisplaySize={w,h}; io.DisplayFramebufferScale={sx,sy}; io.DeltaTime=1.f/60;
    ImGui_ImplOpenGL3_NewFrame(); ImGui::NewFrame();
    ImGui::SetNextWindowPos({0,0}); ImGui::SetNextWindowSize({w,h});
    ImGui::Begin("Observatory", nullptr, ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_NoMove |
        ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoScrollWithMouse);
    bool changed=false;
    for(int i=0;i<3;i++) {
        ImGui::PushID(i);
        ImGui::SetCursorPos({14,9.f+i*54.f});
        ImGui::TextColored({.66f,.81f,.76f,1}, "%s",labels[i]);
        ImGui::SetCursorPos({14,26.f+i*54.f});
        ImGui::SetNextItemWidth(std::max(20.f,w-28));
        const auto flags=ImGuiSliderFlags_NoInput|ImGuiSliderFlags_AlwaysClamp;
        if(i==2) changed|=ImGui::SliderInt("##value",&decals,0,96,"%d",flags);
        else changed|=ImGui::SliderFloat("##value",i==0?&density:&orbit,0,100,"%.0f%%",flags);
        const auto a=ImGui::GetItemRectMin(), b=ImGui::GetItemRectMax();
        bounds[i][0]=a.x;bounds[i][1]=a.y;bounds[i][2]=b.x;bounds[i][3]=b.y;
        if(keyboardFocus && i==selected) ImGui::GetWindowDrawList()->AddRect({a.x-2,a.y-2},{b.x+2,b.y+2},IM_COL32(242,192,114,255),4);
        ImGui::PopID();
    }
    ImGui::End(); ImGui::Render();
    glViewport(0,0,int(std::round(w*sx)),int(std::round(h*sy)));
    glClearColor(.063f,.096f,.11f,1);glClear(GL_COLOR_BUFFER_BIT);
    ImGui_ImplOpenGL3_RenderDrawData(ImGui::GetDrawData());
    return changed;
}
void panel_shutdown() {
    if(ImGui::GetCurrentContext()) {
        emscripten_webgl_make_context_current(context);
        if(ImGui::GetIO().BackendRendererUserData) ImGui_ImplOpenGL3_Shutdown();
        ImGui::DestroyContext();
    }
    if(context>0) emscripten_webgl_destroy_context(context);
    context=0;
}
}
