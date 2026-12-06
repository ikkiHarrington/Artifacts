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

project(pio_intro C CXX ASM)

# Initialise the Raspberry Pi Pico SDK
pico_sdk_init()

# Add executable. Default name is the project name, version 0.1

add_executable(pio_intro main.c )

# .pio ファイルを pioasm で C のヘッダー(build/*.pio.h)に変換する
pico_generate_pio_header(pio_intro ${CMAKE_CURRENT_LIST_DIR}/blink.pio)
pico_generate_pio_header(pio_intro ${CMAKE_CURRENT_LIST_DIR}/uart_tx.pio)
pico_generate_pio_header(pio_intro ${CMAKE_CURRENT_LIST_DIR}/uart_rx.pio)

pico_set_program_name(pio_intro "pio_intro")
pico_set_program_version(pio_intro "0.1")

# Modify the below lines to enable/disable output over UART/USB
pico_enable_stdio_uart(pio_intro 0)  # GP0・GP1 は PIO の UART に使うので、printf は USB に出す
pico_enable_stdio_usb(pio_intro 1)

# Add the standard library to the build
target_link_libraries(pio_intro
        pico_stdlib
        hardware_pio)

# Add the standard include files to the build
target_include_directories(pio_intro PRIVATE
        ${CMAKE_CURRENT_LIST_DIR}
)

pico_add_extra_outputs(pio_intro)

