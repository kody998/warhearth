# Shadow Wizard Money Gang with its rules engine. The engine needs Java, so the image carries a Java runtime next to Node.
FROM eclipse-temurin:21-jre AS java

FROM node:22-slim
COPY --from=java /opt/java/openjdk /opt/java
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY rules rules
COPY server server
COPY shared shared
COPY public public
ENV PORT=3000 DATA_DIR=/data WARHEARTH_JAVA=/opt/java/bin/java
RUN mkdir /data && chown node /data
EXPOSE 3000
# Storage attached at /data belongs to root, so hand it over first. The game itself never runs as root.
CMD ["sh", "-c", "if [ \"$(id -u)\" = 0 ] && command -v setpriv >/dev/null; then chown -R node:node \"$DATA_DIR\"; export HOME=/home/node; exec setpriv --reuid=node --regid=node --init-groups node server/index.js; fi; exec node server/index.js"]
