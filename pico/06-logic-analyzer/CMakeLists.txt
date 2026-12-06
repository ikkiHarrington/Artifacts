# Generated Cmake Pico project file

cmake_minimum_required(VERSION 3.13)

set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

# Initialise pico_sdk from installed location
# (note this can come from environment, CMake cache etc)

# == DO NOT EDIT THE FOLLOWING LINES for the Raspberry Pi Pico VS Code Extension to work ==
if(WIN32)
    set(USERHOME $ENV{USERPROFILE})
else()
    set(USERHOME $ENV{HOME})
endif()
set(sdkVersion 2.3.1)
set(toolchainVersion 15_2_Rel1)
set(picotoolVersion 2.3.1)
set(picoVscode ${USERHOME}/.pico-sdk/cmake/pico-vscode.cmake)
if (EXISTS ${picoVscode})
    include(${picoVscode})
endif()
# ====================================================================================
set(PICO_BOARD pico CACHE STRING "Board type")

# デバッガで変数を追いやすいよう、既定を Debug ビルドにする(SDK の既定は Release)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Debug CACHE STRING "Build type" FORCE)
endif()

# Pull in Raspberry Pi Pico SDK (must be before project)
include(pico_sdk_import.cmake)

project(logic_analyzer C CXX ASM)

# Initialise the Raspberry Pi Pico SDK
pico_sdk_init()

# Add executable. Default name is the project name, version 0.1

add_executable(logic_analyzer main.c )

pico_set_program_name(logic_analyzer "logic_analyzer")
pico_set_program_version(logic_analyzer "0.1")

# Modify the below lines to enable/disable output over UART/USB
pico_enable_stdio_uart(logic_analyzer 1)
pico_enable_stdio_usb(logic_analyzer 0)  # 取り込みの間は割り込みを止めて USB が応答できなくなるので、出力は UART だけにする

# Add the standard library to the build
target_link_libraries(logic_analyzer
        pico_stdlib)

# Add the standard include files to the build
target_include_directories(logic_analyzer PRIVATE
        ${CMAKE_CURRENT_LIST_DIR}
)

pico_add_extra_outputs(logic_analyzer)

