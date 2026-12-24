# Pin the base images by digest in production, e.g.
#   docker build --build-arg NODE_IMAGE=node:24-alpine@sha256:... .
# Keeping them as build args lets operators freeze digests without editing this
# file, while the default stays readable.
ARG NODE_IMAGE=node:24-alpine
ARG NGINX_IMAGE=nginx:1.27-alpine
FROM ${NODE_IMAGE} AS build
WORKDIR /src
COPY web/package.json web/package-lock.json* ./
RUN npm ci
COPY web ./
# prepare:vditor 会把 Vditor 运行时资产复制到 public/vditor，避免管理员会话
# 在运行时访问第三方 CDN。
RUN npm run build

FROM ${NGINX_IMAGE}
ARG VERSION=dev
ARG COMMIT=unknown
ARG BUILD_TIME=unknown
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
LABEL org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${COMMIT}" \
      org.opencontainers.image.created="${BUILD_TIME}"
EXPOSE 80
