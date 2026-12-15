package main

import (
    "encoding/json"
    "io"
    "log"
    "net/http"
    "os"
    "regexp"
    "strconv"
    "strings"
    "time"
)

type Item struct {
    ID int `json:"id"`
    Title string `json:"title"`
    State string `json:"state"`
}

var items = []Item{{1, "Review brief", "open"}, {2, "Plan work", "done"}}
var idPattern = regexp.MustCompile("^[1-9][0-9]{0,8}$")
var minutePattern = regexp.MustCompile("^[1-9][0-9]{0,3}$")

func handle(w http.ResponseWriter, r *http.Request) {
    reply := func(status int, data any) {
        w.Header().Set("Content-Type", "application/json")
        w.Header().Set("Cache-Control", "no-store")
        w.WriteHeader(status)
        _ = json.NewEncoder(w).Encode(data)
    }
    fail := func(code int, reason string) { reply(code, map[string]string{"error": reason}) }
    path := r.URL.EscapedPath()
    if path == "/estimates" {
        if r.Method != "POST" { fail(405, "method_not_allowed"); return }
        media := strings.TrimSpace(strings.SplitN(r.Header.Get("Content-Type"), ";", 2)[0])
        if !strings.EqualFold(media, "text/plain") { fail(415, "unsupported_media_type"); return }
        body, err := io.ReadAll(io.LimitReader(r.Body, 5))
        minutes, parseErr := strconv.Atoi(string(body))
        if err != nil || parseErr != nil || !minutePattern.Match(body) || minutes > 1440 {
            fail(400, "invalid_minutes"); return
        }
        reply(200, map[string]int{"minutes": minutes, "blocks": (minutes+14)/15}); return
    }
    if r.Method != "GET" { fail(405, "method_not_allowed"); return }
    switch path {
    case "/health", "/ready":
        status := "ok"
        if path == "/ready" { status = "ready" }
        reply(200, map[string]string{"service": "@@ID@@", "status": status}); return
    case "/work-items":
        reply(200, map[string]any{"items": items}); return
    }
    if strings.HasPrefix(path, "/work-items/") {
        key := strings.TrimPrefix(path, "/work-items/")
        if !idPattern.MatchString(key) { fail(400, "invalid_id"); return }
        id, _ := strconv.Atoi(key)
        for _, item := range items {
            if item.ID == id { reply(200, item); return }
        }
    }
    fail(404, "not_found")
}

func main() {
    host, port := "127.0.0.1", os.Getenv("PORT")
    if os.Getenv("HOST") == "0.0.0.0" { host = "0.0.0.0" }
    if port == "" { port = "@@PORT@@" }
    server := http.Server{Addr: host + ":" + port, Handler: http.HandlerFunc(handle),
        ReadTimeout: 10*time.Second, WriteTimeout: 10*time.Second}
    log.Fatal(server.ListenAndServe())
}
