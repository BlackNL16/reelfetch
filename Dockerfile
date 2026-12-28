FROM node:22-alpine

WORKDIR /app
COPY package.json server.js notify.js servarr.js storage.js ./
COPY public ./public

RUN mkdir -p /downloads

ENV PORT=8787
ENV DOWNLOAD_DIR=/downloads
EXPOSE 8787

CMD ["node", "server.js"]
