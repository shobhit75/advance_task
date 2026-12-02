FROM node:20-alpine AS deps
WORKDIR /app
COPY apps/web/package.json ./package.json
RUN npm install

FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY apps/web/ ./
ARG API_INTERNAL_URL=http://api:4000
ARG ANALYTICS_INTERNAL_URL=http://analytics:8000
ARG NEXT_PUBLIC_WS_URL=/
ENV API_INTERNAL_URL=${API_INTERNAL_URL}
ENV ANALYTICS_INTERNAL_URL=${ANALYTICS_INTERNAL_URL}
ENV NEXT_PUBLIC_WS_URL=${NEXT_PUBLIC_WS_URL}
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
