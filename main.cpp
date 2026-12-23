#include "httplib.h"
#include <nlohmann/json.hpp>
#include <sqlite3.h>
#include <iostream>
#include <mutex>
#include <string>
using namespace httplib;
using namespace std;
using json = nlohmann::json;
static sqlite3* db = nullptr;
static std::mutex dbMutex;

static bool sql(const char* query) {
  char* err=nullptr; int rc=sqlite3_exec(db,query,nullptr,nullptr,&err);
  if(rc!=SQLITE_OK){cerr<<"SQLite: "<<(err?err:"error")<<'\n';sqlite3_free(err);return false;}
  return true;
}
static bool initDb() {
  if(sqlite3_open("elearning.db",&db)!=SQLITE_OK) return false;
  sql("PRAGMA journal_mode=WAL;");
  return sql("CREATE TABLE IF NOT EXISTS app_state(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);")
      && sql("INSERT OR IGNORE INTO app_state(id,payload) VALUES(1,'{\"students\":[],\"instructors\":[],\"courses\":[],\"materials\":[]}');");
}
static json getState() {
  lock_guard<std::mutex> lock(dbMutex);
  sqlite3_stmt* st=nullptr;
  json fallback={{"students",json::array()},{"instructors",json::array()},{"courses",json::array()},{"materials",json::array()}};
  if(sqlite3_prepare_v2(db,"SELECT payload FROM app_state WHERE id=1",-1,&st,nullptr)==SQLITE_OK && sqlite3_step(st)==SQLITE_ROW){
    auto p=reinterpret_cast<const char*>(sqlite3_column_text(st,0));
    if(p){try{fallback=json::parse(p);}catch(...){cerr<<"Invalid JSON in database\n";}}
  }
  sqlite3_finalize(st); return fallback;
}
static bool putState(const json& value) {
  lock_guard<std::mutex> lock(dbMutex);
  sqlite3_stmt* st=nullptr;
  if(sqlite3_prepare_v2(db,"UPDATE app_state SET payload=?,updated_at=CURRENT_TIMESTAMP WHERE id=1",-1,&st,nullptr)!=SQLITE_OK)return false;
  string body=value.dump();
  sqlite3_bind_text(st,1,body.c_str(),static_cast<int>(body.size()),SQLITE_TRANSIENT);
  bool ok=sqlite3_step(st)==SQLITE_DONE;sqlite3_finalize(st);return ok;
}
int main(){
  if(!initDb()){std::cerr<<"Cannot open/create elearning.db\n";return 1;}
  httplib::Server server;
  server.set_default_headers({
    {"Access-Control-Allow-Origin", "*"},
    {"Access-Control-Allow-Methods", "GET, PUT, OPTIONS"},
    {"Access-Control-Allow-Headers", "Content-Type"}
});

server.Options(R"(/api/.*)", [](const httplib::Request&, httplib::Response& res) {
    res.status = 204;
});
  server.Get("/api/health",[](const auto&,auto& res){res.set_content("{\"status\":\"ok\"}","application/json");});
  server.Get("/api/state",[](const auto&,auto& res){res.set_content(getState().dump(),"application/json; charset=utf-8");});
  server.Put("/api/state",[](const httplib::Request& req,httplib::Response& res){
    try{
      json v=json::parse(req.body);
      if(!v.is_object()){res.status=400;res.set_content("{\"error\":\"Expected JSON object\"}","application/json");return;}
      for(const char* k:{"students","instructors","courses","materials"}){
        if(!v.contains(k))v[k]=json::array();
        if(!v[k].is_array()){res.status=400;res.set_content("{\"error\":\"Collections must be arrays\"}","application/json");return;}
      }
      if(!putState(v)){res.status=500;res.set_content("{\"error\":\"SQLite write failed\"}","application/json");return;}
      res.set_content("{\"saved\":true}","application/json");
    }catch(...){res.status=400;res.set_content("{\"error\":\"Invalid JSON\"}","application/json");}
  });
  server.set_mount_point("/","./public");
  cerr<<"Portal: http://localhost:8080\nSQLite file: elearning.db\n";
  server.listen("127.0.0.1",8080);
  sqlite3_close(db);

}
