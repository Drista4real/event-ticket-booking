# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts
COPY frontend/ ./

ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_ENABLE_MOCK_CHECKOUT=true
ARG VITE_ENABLE_GOOGLE_AUTH=false
RUN node <<'JS'
const url = URL.parse(process.env.VITE_SUPABASE_URL ?? '')
const local = url?.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
const validOrigin = (url?.protocol === 'https:' || local) &&
  url.pathname === '/' && !url.username && !url.password && !url.search && !url.hash
const validKey = /^sb_publishable_[A-Za-z0-9_-]+$/.test(process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')
const validCheckout = ['true', 'false'].includes(process.env.VITE_ENABLE_MOCK_CHECKOUT)
if (!validOrigin || !validKey || !validCheckout) {
  console.error('Provide a Supabase origin (HTTPS or loopback HTTP), a publishable key and a boolean checkout flag.')
  process.exit(1)
}
JS
RUN npm run build

FROM eclipse-temurin:25-jdk-noble AS backend-build
WORKDIR /build/backend
COPY backend/.mvn/ ./.mvn/
COPY backend/pom.xml ./
COPY --chmod=755 backend/mvnw ./mvnw
COPY backend/src/main/ ./src/main/
COPY --from=frontend-build /build/frontend/dist/ ./src/main/resources/static/
RUN --mount=type=cache,target=/root/.m2 ./mvnw --batch-mode --no-transfer-progress -Dmaven.test.skip=true package

FROM eclipse-temurin:25-jre-noble
WORKDIR /app
ENV SPRING_PROFILES_ACTIVE=demo \
    JAVA_TOOL_OPTIONS=-Xmx256m
COPY --from=backend-build --chmod=444 /build/backend/target/event-ticket-booking-*.jar /app/app.jar
RUN mkdir -m 0755 /app/certs
COPY --chmod=444 deploy/supabase-root-2021.crt /app/certs/supabase-root-2021.crt
USER 10001:10001
EXPOSE 10000
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
