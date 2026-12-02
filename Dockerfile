FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN node --max-old-space-size=1024 scripts/build-product.mjs
FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist-product ./dist-product
ENV HOST=0.0.0.0 PORT=3000 NODE_ENV=production
EXPOSE 3000
CMD ["node","dist-product/server.mjs"]
