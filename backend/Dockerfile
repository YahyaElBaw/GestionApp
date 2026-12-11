FROM node:22-alpine AS builder
WORKDIR /app

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci

COPY backend ./backend
COPY docs ./docs
RUN npm --prefix backend run build

FROM node:22-alpine AS runner
WORKDIR /app/backend
ENV NODE_ENV=production

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/backend/dist ./dist
COPY --from=builder /app/docs ../docs
RUN mkdir -p ./uploads

EXPOSE 3000
CMD ["node", "dist/main.js"]
