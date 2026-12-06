FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY public ./public
COPY src ./src
COPY db ./db
COPY scripts ./scripts
RUN mkdir /app/downloads
USER node
ENV NODE_ENV=production BIND=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "src/server.mjs"]
