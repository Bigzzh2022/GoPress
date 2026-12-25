package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"
	_ "time/tzdata"

	"firefly/internal/api"
	"firefly/internal/buildinfo"
	"firefly/internal/config"
	"firefly/internal/content"
	"firefly/internal/search"
	"firefly/internal/store"
)

var (
	version   = "dev"
	commit    = "unknown"
	buildTime = "unknown"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})).
		With("service", "firefly-api", "version", version, "commit", commit, "builtAt", buildTime)
	if err := run(logger); err != nil {
		logger.Error("server exited", "error", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	buildinfo.Version, buildinfo.Commit, buildinfo.BuildTime = version, commit, buildTime
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(cfg.DataDir, 0o755); err != nil {
		return err
	}
	if err := os.MkdirAll(cfg.UploadsDir, 0o755); err != nil {
		return err
	}
	db, err := store.Open(filepath.Join(cfg.DataDir, "firefly.db"))
	if err != nil {
		return err
	}
	defer db.Close()
	if err := db.Migrate(); err != nil {
		return err
	}

	posts, err := content.NewManager(cfg.ContentDir, filepath.Join(filepath.Dir(cfg.ContentDir), "trash"))
	if err != nil {
		return err
	}
	index, err := search.Open(filepath.Join(cfg.DataDir, "search"))
	if err != nil {
		return err
	}
	defer index.Close()
	if err := rebuildIndex(index, posts); err != nil {
		logger.Warn("initial index rebuild failed", "error", err)
	}

	server, err := api.New(cfg, db, posts, index, logger)
	if err != nil {
		return err
	}
	router := server.Router()
	router.Static("/uploads", cfg.UploadsDir)

	httpServer := &http.Server{
		Addr:              cfg.Addr,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       60 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go func() {
		logger.Info("listening", "addr", cfg.Addr)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("listen failed", "error", err)
			stop()
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return httpServer.Shutdown(shutdownCtx)
}

func rebuildIndex(index *search.Index, posts *content.Manager) error {
	docs := posts.SearchDocs()
	payload := make([]search.Document, 0, len(docs))
	for _, doc := range docs {
		payload = append(payload, search.Document{
			Slug: doc.Slug, Title: doc.Title, Description: doc.Description,
			Content: doc.Content, Category: doc.Category, Tags: joinTags(doc.Tags),
		})
	}
	return index.Rebuild(payload)
}

func joinTags(tags []string) string {
	result := ""
	for i, tag := range tags {
		if i > 0 {
			result += " "
		}
		result += tag
	}
	return result
}
