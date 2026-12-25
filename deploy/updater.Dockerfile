FROM alpine:3.21

RUN apk add --no-cache \
    bash \
    ca-certificates \
    curl \
    docker-cli \
    docker-cli-compose \
    git \
    jq \
    tzdata

COPY deploy/updater.sh /usr/local/bin/firefly-updater
RUN chmod +x /usr/local/bin/firefly-updater

ENTRYPOINT ["/usr/local/bin/firefly-updater"]
