cmake_minimum_required(VERSION 3.20)
project(no_goblins_please LANGUAGES CXX)
set(CMAKE_CXX_EXTENSIONS OFF)

include(native/gate_excerpts.cmake)

add_library(ngp_core STATIC native/src/replay.cpp native/src/room.cpp native/src/hollow.cpp native/src/room_damage.cpp)
target_compile_features(ngp_core PUBLIC cxx_std_20)
target_include_directories(ngp_core PUBLIC native/include PRIVATE native/vendor)

add_executable(ngp-replay native/src/replay_cli.cpp)
target_include_directories(ngp-replay PRIVATE native/vendor)
target_include_directories(ngp-replay SYSTEM PRIVATE native/vendor/cli11/include native/vendor/spdlog/include)
if(CMAKE_CXX_COMPILER_ID STREQUAL "MSVC")
    target_compile_options(ngp-replay PRIVATE /utf-8 /Zc:__cplusplus)
endif()
find_package(Threads REQUIRED)
target_link_libraries(ngp-replay PRIVATE ngp_core Threads::Threads)

# Desktop games and headless simulation hosts may share the same optional recorder.
if(NOT EMSCRIPTEN)
    add_library(ngp_playtest_log STATIC EXCLUDE_FROM_ALL native/src/playtest_log.cpp)
    target_link_libraries(ngp_playtest_log PUBLIC ngp_core PRIVATE Threads::Threads)
    target_include_directories(ngp_playtest_log PRIVATE native/vendor)
    target_include_directories(ngp_playtest_log SYSTEM PRIVATE native/vendor/spdlog/include)
    if(MSVC)
        target_compile_options(ngp_playtest_log PRIVATE /utf-8 /Zc:__cplusplus)
    endif()
endif()

install(TARGETS ngp-replay RUNTIME DESTINATION bin)
install(FILES LICENSE native/vendor/nlohmann/LICENSE.MIT DESTINATION licences)
install(FILES native/vendor/cli11/LICENSE-CLI11.txt native/vendor/spdlog/LICENSE-spdlog.txt
    native/vendor/spdlog/include/spdlog/fmt/bundled/fmt.license.rst DESTINATION licences)
install(FILES prototypes/first-level/replays/greybox-gate-bot.json
    prototypes/first-level/replays/running-jump-throw.json DESTINATION replays)
install(FILES prototypes/first-level/levels/test-room.txt DESTINATION levels)

if(EMSCRIPTEN)
    # The Node runner reads local replay files. The browser room has no file access.
    target_compile_options(ngp_core PRIVATE -fexceptions)
    target_compile_options(ngp-replay PRIVATE -fexceptions)
    target_link_options(ngp-replay PRIVATE -fexceptions -sNODERAWFS=1 -sENVIRONMENT=node -sEXIT_RUNTIME=1)
    set_target_properties(ngp-replay PROPERTIES SUFFIX ".cjs")
endif()

include(CTest)
if(BUILD_TESTING AND NOT CMAKE_CROSSCOMPILING)
    add_executable(ngp-room-contract native/tests/portable_room_contract.cpp)
    target_link_libraries(ngp-room-contract PRIVATE ngp_core)
    add_test(NAME portable-room-contract COMMAND ngp-room-contract)
    add_executable(ngp-damage-contract native/tests/encounter_damage_contract.cpp)
    target_link_libraries(ngp-damage-contract PRIVATE ngp_core)
    add_test(NAME encounter-damage-contract COMMAND ngp-damage-contract)
    find_package(Python3 3.8 REQUIRED COMPONENTS Interpreter)
    add_test(NAME replay-contract COMMAND "${Python3_EXECUTABLE}"
        "${CMAKE_CURRENT_SOURCE_DIR}/native/tests/check_replays.py" $<TARGET_FILE:ngp-replay>)
endif()

option(NGP_BUILD_ROOM "Build the playable SDL3 test room" OFF)
if(NGP_BUILD_ROOM)
    include(native/playable.cmake)
endif()
