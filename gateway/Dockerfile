FROM phpswoole/swoole:php8.3-alpine

RUN apk add --no-cache protobuf-dev protoc git unzip

WORKDIR /app

# Встановлюємо Composer
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

COPY gateway/composer.json ./
RUN composer install --no-dev --optimize-autoloader

# Копіюємо контракт і генеруємо PHP Protobuf класи
COPY proto /proto
RUN mkdir -p /app/src/Proto && \
    protoc --proto_path=/proto --php_out=/app/src/Proto /proto/tv.proto && \
    composer dump-autoload --optimize

COPY gateway/src /app/src

EXPOSE 8080
CMD ["php", "/app/src/server.php"]
