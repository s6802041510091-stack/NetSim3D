# Net-Desktop (Simulation), built from the copy in this folder.
# Copied from github.com/Mxles-Arm/Net-Desktop at b293742 (2026-11-01) and
# reworked here since 2026-11-30 (see ORIGIN.md).
FROM node:24-alpine
WORKDIR /app
COPY backend/package.json backend/package-lock.json backend/
RUN cd backend && npm ci --omit=dev
COPY package.json ./
COPY backend backend
COPY frontend frontend
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["node", "backend/src/server.js"]
