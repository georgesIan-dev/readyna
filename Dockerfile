# Multiplayer card-game server (Tong-its, Pusoy, Color Clash) for Render's Docker runtime.
# Builds from the repository root: the server runs the rules in resources/js/game.
# Render sets PORT; the server listens on it (8787 when PORT is not set).
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY game-server/package.json game-server/package-lock.json game-server/
RUN cd game-server && npm ci --omit=dev

COPY game-server/server.js game-server/
COPY game-server/games/ game-server/games/
COPY resources/js/game/ resources/js/game/

EXPOSE 8787
CMD ["node", "game-server/server.js"]
