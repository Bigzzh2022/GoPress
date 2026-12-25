.PHONY: dev-api dev-web test vet build docker-up docker-down docker-logs

VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
COMMIT ?= $(shell git rev-parse HEAD 2>/dev/null || echo unknown)
BUILD_TIME ?= $(shell date -u +%Y-%m-%dT%H:%M:%SZ)
LDFLAGS := -X main.version=$(VERSION) -X main.commit=$(COMMIT) -X main.buildTime=$(BUILD_TIME)

dev-api:
	go -C server run ./cmd/firefly-api

dev-web:
	npm --prefix web run dev

test:
	go -C server test ./...
	npm --prefix web test -- --run

vet:
	go -C server vet ./...
	npm --prefix web run typecheck

build:
	go -C server build -trimpath -ldflags="$(LDFLAGS)" -o data/bin/firefly-api ./cmd/firefly-api
	npm --prefix web run build

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f --tail=100
