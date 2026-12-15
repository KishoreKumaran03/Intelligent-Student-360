FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY backend ./backend
COPY sample-data ./sample-data
ENV AI_HOST=0.0.0.0
EXPOSE 4000
CMD ["node", "backend/server.js"]
