# Capture the source being built. Packaging may happen from a different checkout.
set(revision "source archive (revision unavailable)")
if(EXISTS "${ROOT}/.git")
    find_package(Git QUIET)
    if(GIT_FOUND)
        execute_process(COMMAND "${GIT_EXECUTABLE}" rev-parse --verify HEAD
            WORKING_DIRECTORY "${ROOT}" OUTPUT_VARIABLE hash OUTPUT_STRIP_TRAILING_WHITESPACE RESULT_VARIABLE rc)
        if(rc EQUAL 0)
            set(revision "${hash}")
            execute_process(COMMAND "${GIT_EXECUTABLE}" status --porcelain
                WORKING_DIRECTORY "${ROOT}" OUTPUT_VARIABLE changes RESULT_VARIABLE rc)
            if(changes OR NOT rc EQUAL 0)
                string(APPEND revision " (local changes)")
            endif()
        endif()
    endif()
endif()
file(CONFIGURE OUTPUT "${OUT}/REVISION.txt" CONTENT "@revision@\n" @ONLY)
file(CONFIGURE OUTPUT "${OUT}/room_build.hpp" CONTENT "#pragma once\ninline constexpr char room_revision[] = \"@revision@\";\n" @ONLY)
