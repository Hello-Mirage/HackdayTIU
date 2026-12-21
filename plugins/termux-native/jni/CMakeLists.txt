cmake_minimum_required(VERSION 3.18.1)
project(termux_pty C)

add_library(termux SHARED termux.c)
target_compile_options(termux PRIVATE -Wall -Wextra -O2)
target_link_options(termux PRIVATE "-Wl,-z,max-page-size=16384")
