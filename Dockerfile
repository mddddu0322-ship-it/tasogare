FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip && pip3 install --break-system-packages --no-cache-dir pymupdf ebooklib && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server/package*.json ./server/
RUN cd server && npm install --omit=dev
COPY server ./server
COPY client ./client
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000 DATA_DIR=/var/data/books UPLOAD_DIR=/tmp/tasogare-uploads
EXPOSE 10000
CMD ["node","server/server.mjs"]
