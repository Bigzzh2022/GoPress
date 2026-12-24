# gojieba 需要 cgo，因此构建阶段开启 CGO，运行阶段使用带 glibc 的精简镜像。
FROM golang:1.25-bookworm AS build
WORKDIR /src
ENV CGO_ENABLED=1 GOOS=linux
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN go build -trimpath -ldflags="-s -w" -o /out/firefly-api ./cmd/firefly-api

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out/firefly-api /usr/local/bin/firefly-api
ENV FIREFLY_ADDR=:8080 \
    FIREFLY_DATA_DIR=/app/data \
    FIREFLY_CONTENT_DIR=/app/content/posts \
    FIREFLY_UPLOADS_DIR=/app/uploads
EXPOSE 8080
VOLUME ["/app/data", "/app/content", "/app/uploads"]
ENTRYPOINT ["firefly-api"]
