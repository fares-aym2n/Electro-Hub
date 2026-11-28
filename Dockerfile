
# Base stage
FROM node:24-alpine AS base

WORKDIR /app

COPY package*.json ./

# Development stage
FROM base AS development

RUN npm ci

COPY . .

EXPOSE 3000

CMD ["npm", "run", "start:dev"]


# Build stage
FROM base AS build

RUN npm ci

COPY . .

RUN npm run build


# Production stage
FROM node:24-alpine AS production

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./

RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist

USER node

EXPOSE 3000

CMD ["node", "dist/src/main.js"]
