# TaskFlow — un singur container care servește și API-ul, și interfața.
FROM node:22-alpine

WORKDIR /app

# Instalăm dependențele separat de cod, ca stratul să fie păstrat în cache.
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=3001
ENV DATABASE_FILE=/data/taskflow.db

# Baza SQLite trebuie să stea pe un volum, altfel se pierde la fiecare repornire.
VOLUME /data
EXPOSE 3001

CMD ["npm", "start"]
