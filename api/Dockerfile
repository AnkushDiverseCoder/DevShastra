# syntax=docker/dockerfile:1.7
# DevShastra API (Spring Boot). Build context: the repository root, so the content/ seed folder is included.
# Dokploy: Build Type = Dockerfile, Docker File = api/Dockerfile, Docker Context Path = .

# ---- Build ----
FROM maven:3-eclipse-temurin-21 AS build
WORKDIR /src
COPY api/pom.xml ./
# Dependencies first, so code changes don't re-download them.
RUN --mount=type=cache,target=/root/.m2 mvn -q -B dependency:go-offline
COPY api/src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -q -B package -DskipTests \
 && cp target/*.jar app.jar \
 && java -Djarmode=tools -jar app.jar extract --layers --launcher --destination /extracted

# ---- Run ----
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app
# Spring Boot layers: rarely-changing dependencies first, so image updates are small.
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
# Seed content, imported only when the database is empty.
COPY content ./content

ENV CONTENT_DIR=/app/content \
    PORT=8080 \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
USER app
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health/readiness >/dev/null || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
