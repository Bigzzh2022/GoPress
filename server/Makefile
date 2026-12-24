.PHONY: run build test vet fmt tidy

run:
	go run ./cmd/firefly-api

build:
	go build -o bin/firefly-api ./cmd/firefly-api

test:
	go test ./...

vet:
	go vet ./...

fmt:
	gofmt -w .

tidy:
	go mod tidy
