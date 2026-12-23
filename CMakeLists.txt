
cmake_minimum_required(VERSION 3.16)

project(ElearningPortal LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)

# Download cpp-httplib
FetchContent_Declare(
    httplib
    GIT_REPOSITORY https://github.com/yhirose/cpp-httplib.git
    GIT_TAG v0.18.3
)

FetchContent_MakeAvailable(httplib)

# Download nlohmann JSON
FetchContent_Declare(
    nlohmann_json
    GIT_REPOSITORY https://github.com/nlohmann/json.git
    GIT_TAG v3.11.3
)

FetchContent_MakeAvailable(nlohmann_json)

# Find SQLite
find_package(SQLite3 REQUIRED)

# Main executable
add_executable(elearning_server main.cpp)

target_link_libraries(
    elearning_server
    PRIVATE
    httplib::httplib
    nlohmann_json::nlohmann_json
    SQLite::SQLite3
)
