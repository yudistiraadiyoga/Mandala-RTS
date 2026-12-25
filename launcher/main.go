// MANDALA launcher: serves the embedded game on 127.0.0.1 and opens it in an
// app-style browser window (Microsoft Edge, which ships with Windows 10/11).
// Saves are written to %AppData%\MANDALA\saves.
package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"sync/atomic"
	"time"
)

//go:embed all:game
var gameFS embed.FS

var safeName = regexp.MustCompile(`[^A-Za-z0-9_\- ]+`)

type saveInfo struct {
	Name      string `json:"name"`
	Faction   string `json:"faction,omitempty"`
	FactionID string `json:"factionId,omitempty"`
	Year      int    `json:"year,omitempty"`
	Turn      int    `json:"turn,omitempty"`
	Time      int64  `json:"time"`
}

func dataDir() string {
	base, err := os.UserConfigDir()
	if err != nil || base == "" {
		base, _ = os.UserHomeDir()
	}
	return filepath.Join(base, "MANDALA")
}

func main() {
	saves := filepath.Join(dataDir(), "saves")
	if err := os.MkdirAll(saves, 0o755); err != nil {
		fatal("Tidak bisa membuat folder simpanan:\n" + err.Error())
	}
	sub, err := fs.Sub(gameFS, "game")
	if err != nil {
		fatal(err.Error())
	}
	addr := "127.0.0.1:0"
	if p := os.Getenv("MANDALA_PORT"); p != "" {
		addr = "127.0.0.1:" + p
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		fatal("Tidak bisa membuka server lokal:\n" + err.Error())
	}
	port := ln.Addr().(*net.TCPAddr).Port

	var lastPing, byeAt atomic.Int64
	quit := make(chan struct{}, 1)
	mux := http.NewServeMux()
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		lastPing.Store(time.Now().Unix())
		byeAt.Store(0)
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, `{"ok":true}`)
	})
	mux.HandleFunc("/api/bye", func(w http.ResponseWriter, r *http.Request) {
		byeAt.Store(time.Now().UnixMilli())
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/api/quit", func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, `{"ok":true}`)
		select {
		case quit <- struct{}{}:
		default:
		}
	})
	mux.HandleFunc("/api/saves", func(w http.ResponseWriter, r *http.Request) {
		entries, _ := os.ReadDir(saves)
		list := []saveInfo{}
		for _, e := range entries {
			if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
				continue
			}
			name := strings.TrimSuffix(e.Name(), ".json")
			info := saveInfo{Name: name}
			if b, err := os.ReadFile(filepath.Join(saves, name+".meta")); err == nil {
				json.Unmarshal(b, &info)
				info.Name = name
			}
			if info.Time == 0 {
				if fi, err := e.Info(); err == nil {
					info.Time = fi.ModTime().UnixMilli()
				}
			}
			list = append(list, info)
		}
		sort.Slice(list, func(i, j int) bool { return list[i].Time > list[j].Time })
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(list)
	})
	mux.HandleFunc("/api/save", func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimSpace(safeName.ReplaceAllString(r.URL.Query().Get("name"), ""))
		if name == "" || len(name) > 60 {
			http.Error(w, "nama tidak valid", http.StatusBadRequest)
			return
		}
		path := filepath.Join(saves, name+".json")
		switch r.Method {
		case http.MethodGet:
			b, err := os.ReadFile(path)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Cache-Control", "no-store")
			w.Write(b)
		case http.MethodPost:
			b, err := io.ReadAll(io.LimitReader(r.Body, 64<<20))
			if err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			var probe struct {
				Meta json.RawMessage `json:"meta"`
			}
			if err := json.Unmarshal(b, &probe); err != nil {
				http.Error(w, "bukan JSON", http.StatusBadRequest)
				return
			}
			tmp := path + ".tmp"
			if err := os.WriteFile(tmp, b, 0o644); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			if err := os.Rename(tmp, path); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			if len(probe.Meta) > 0 {
				os.WriteFile(filepath.Join(saves, name+".meta"), probe.Meta, 0o644)
			}
			io.WriteString(w, `{"ok":true}`)
		case http.MethodDelete:
			os.Remove(path)
			os.Remove(filepath.Join(saves, name+".meta"))
			io.WriteString(w, `{"ok":true}`)
		default:
			http.Error(w, "metode tidak didukung", http.StatusMethodNotAllowed)
		}
	})
	files := http.FileServer(http.FS(sub))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		switch {
		case strings.HasSuffix(r.URL.Path, ".js"):
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		case strings.HasSuffix(r.URL.Path, ".css"):
			w.Header().Set("Content-Type", "text/css; charset=utf-8")
		case strings.HasSuffix(r.URL.Path, ".woff2"):
			w.Header().Set("Content-Type", "font/woff2")
		case strings.HasSuffix(r.URL.Path, ".ogg"):
			w.Header().Set("Content-Type", "audio/ogg")
		case strings.HasSuffix(r.URL.Path, ".wasm"):
			w.Header().Set("Content-Type", "application/wasm")
		case strings.HasSuffix(r.URL.Path, ".svg"):
			w.Header().Set("Content-Type", "image/svg+xml")
		}
		files.ServeHTTP(w, r)
	})
	srv := &http.Server{Handler: mux}
	go srv.Serve(ln)

	url := fmt.Sprintf("http://127.0.0.1:%d/index.html", port)
	done := make(chan struct{}, 1)
	dedicated := false
	if os.Getenv("MANDALA_NO_BROWSER") == "" {
		dedicated = openWindow(url, done)
	} else {
		fmt.Println("MANDALA berjalan di", url)
	}

	// Exit when the game window closes, the game asks to quit, or (fallback mode)
	// the page stops sending heartbeats.
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	started := time.Now()
	for {
		select {
		case <-done:
			if dedicated {
				return
			}
		case <-quit:
			time.Sleep(300 * time.Millisecond)
			return
		case <-ticker.C:
			lp := lastPing.Load()
			if b := byeAt.Load(); b > 0 && time.Since(time.UnixMilli(b)) > 5*time.Second {
				return // window closed and no reload followed
			}
			limit := 3 * time.Minute
			if dedicated {
				limit = 2 * time.Minute // browser may linger in the background after the window closes
			}
			if lp > 0 && time.Since(time.Unix(lp, 0)) > limit {
				return
			}
			if lp == 0 && time.Since(started) > 5*time.Minute {
				return
			}
		}
	}
}

// openWindow launches an app-mode browser window. It returns true when the
// launched process belongs only to this game (so its exit means the window closed).
func openWindow(url string, done chan struct{}) bool {
	profile := filepath.Join(dataDir(), "browser")
	if cache, err := os.UserCacheDir(); err == nil {
		profile = filepath.Join(cache, "MANDALA", "browser")
	}
	args := []string{
		"--app=" + url,
		"--user-data-dir=" + profile,
		"--no-first-run",
		"--no-default-browser-check",
		"--disable-background-timer-throttling",
		"--disable-renderer-backgrounding",
		"--autoplay-policy=no-user-gesture-required",
		"--disable-features=Translate,msEdgeTranslate,EdgeCollections,msEdgeShopping,msHubApps",
		"--window-size=1600,900",
		"--start-maximized",
		"--force_high_performance_gpu", // laptops with two GPUs: without it the browser picks the weaker one
	}
	for _, exe := range browserCandidates() {
		if _, err := os.Stat(exe); err != nil {
			continue
		}
		cmd := exec.Command(exe, args...)
		if err := cmd.Start(); err != nil {
			continue
		}
		go func() { cmd.Wait(); done <- struct{}{} }()
		return true
	}
	// last resort: default browser (heartbeat decides when to exit)
	openDefault(url)
	return false
}

func browserCandidates() []string {
	if runtime.GOOS == "windows" {
		var out []string
		roots := []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LocalAppData")}
		for _, r := range roots {
			if r != "" {
				out = append(out, filepath.Join(r, "Microsoft", "Edge", "Application", "msedge.exe"))
			}
		}
		for _, r := range roots {
			if r != "" {
				out = append(out, filepath.Join(r, "Google", "Chrome", "Application", "chrome.exe"))
			}
		}
		return out
	}
	if runtime.GOOS == "darwin" {
		return []string{"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
	}
	var out []string
	for _, n := range []string{"microsoft-edge", "google-chrome", "chromium", "chromium-browser"} {
		if p, err := exec.LookPath(n); err == nil {
			out = append(out, p)
		}
	}
	return out
}

func openDefault(url string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		exec.Command("open", url).Start()
	default:
		exec.Command("xdg-open", url).Start()
	}
}
