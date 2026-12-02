cmake_minimum_required(VERSION 3.20)
project(no_goblins_please LANGUAGES CXX)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(ngp_core STATIC native/src/replay.cpp native/src/room.cpp)
target_compile_features(ngp_core PUBLIC cxx_std_20)
target_include_directories(ngp_core PUBLIC native/include PRIVATE native/vendor)

add_executable(ngp-replay native/src/replay_cli.cpp)
target_include_directories(ngp-replay PRIVATE native/vendor)
target_link_libraries(ngp-replay PRIVATE ngp_core)

install(TARGETS ngp-replay RUNTIME DESTINATION bin)
install(FILES LICENSE native/vendor/nlohmann/LICENSE.MIT DESTINATION licences)
install(FILES prototypes/first-level/replays/greybox-gate-bot.json
    prototypes/first-level/replays/running-jump-throw.json DESTINATION replays)
install(FILES prototypes/first-level/levels/test-room.txt DESTINATION levels)

include(CTest)
if(BUILD_TESTING)
    find_package(Python3 3.8 REQUIRED COMPONENTS Interpreter)
    add_test(NAME replay-contract COMMAND "${Python3_EXECUTABLE}"
        "${CMAKE_CURRENT_SOURCE_DIR}/native/tests/check_replays.py" $<TARGET_FILE:ngp-replay>)
endif()
