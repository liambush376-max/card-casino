# Multiplayer WebSocket relay only
FROM node:22-alpine
WORKDIR /app

COPY server/package.json ./
RUN npm install --omit=dev

COPY server/index.mjs ./

ENV PORT=8787
EXPOSE 8787

CMD ["node", "index.mjs"]
