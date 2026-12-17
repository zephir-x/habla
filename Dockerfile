# Stage 1: Build static React + TypeScript + Tailwind SPA bundle.
FROM node:22-alpine AS frontend-build
WORKDIR /src/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# Stage 2: Restore and publish .NET 11 Minimal API backend.
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS backend-build
WORKDIR /src

COPY backend/Habla.Api.csproj backend/
RUN dotnet restore backend/Habla.Api.csproj

COPY backend/ backend/
RUN dotnet publish backend/Habla.Api.csproj -c Release -o /app/publish --no-restore

# Stage 3: Minimal ASP.NET Core runtime serving API and SPA static files from wwwroot.
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
ARG APP_UID=1654
WORKDIR /app

ENV ASPNETCORE_HTTP_PORTS=8080 \
    DOTNET_gcServer=0

COPY --from=backend-build /app/publish ./
COPY --from=frontend-build /src/frontend/dist ./wwwroot

RUN mkdir -p /app/data/keys && chown -R ${APP_UID}:${APP_UID} /app/data

USER ${APP_UID}
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["dotnet", "Habla.Api.dll", "--healthcheck"]

ENTRYPOINT ["dotnet", "Habla.Api.dll"]
