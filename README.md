# E-Learning Portal — C++ backend + SQLite

The existing HTML portal is retained. `public/logic.js` now loads and saves portal records through the C++ API. The C++ server stores the complete application state in `elearning.db`, separate from frontend files. Editing HTML/CSS/JS and refreshing will not erase the SQLite database.

## Build on Windows
Install Visual Studio Build Tools (Desktop development with C++), CMake, and SQLite3 development package.
Open PowerShell in this folder:
```powershell
cmake -S . -B build
cmake --build build --config Release
.\build\Release\elearning_server.exe
```
First CMake configure downloads cpp-httplib and nlohmann/json, so internet is required once.
Open http://localhost:8080. Do not open index.html using file://.

## Keep data safe
- Keep `elearning.db`; it is the persistent database.
- Stop the server before backing up the database file.
- Store backups outside this folder.
- The Admin Settings "Reset All Data" button intentionally clears records.

## Important limitations/security
This is a local educational starter backend. Existing demo login credentials and role checks remain in frontend JavaScript; this is NOT secure for public hosting. Add server-side authentication, sessions, role authorization, HTTPS, and validation before deploying online.
Uploaded local video files are still temporary browser object URLs; video metadata/links persist, but actual uploaded video bytes do not. A permanent upload endpoint/storage is needed for that feature.
