# Imagem para o Fly.io ou qualquer host com Docker. Sem dependências npm.
FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY package.json hub.js index.js server.js ./
COPY lib ./lib
COPY data ./data
COPY modules ./modules
USER node
EXPOSE 8080
CMD ["node", "server.js"]
