FROM node:24-alpine3.25 AS build

WORKDIR /app

RUN apk add --no-cache python3 make g++ && apk upgrade --no-cache

COPY package*.json ./
RUN npm ci --omit=dev

FROM node:24-alpine3.25 AS runtime

WORKDIR /app
RUN apk upgrade --no-cache

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node . .

EXPOSE 5000

ENV NODE_ENV=production
ENV PORT=5000

USER node
CMD ["node", "src/server.js"]
