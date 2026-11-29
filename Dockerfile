FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
RUN npm ci --omit=dev && npm cache clean --force
COPY server/src server/src
COPY shared shared
USER node
ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "server/src/index.js"]
