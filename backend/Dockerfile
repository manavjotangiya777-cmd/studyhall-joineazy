FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit
COPY src ./src
COPY db ./db
USER node
CMD ["node","src/server.ts"]
