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
USER node
EXPOSE 3000
CMD ["node", "server/index.js"]
