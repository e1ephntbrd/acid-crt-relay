FROM golang:1.25-alpine AS builder
RUN apk add --no-cache protobuf-dev protoc git
RUN go install google.golang.org/protobuf/cmd/protoc-gen-go@latest && \
    go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest

WORKDIR /app
COPY proto ./proto
COPY workers/stream-relay/go.mod workers/stream-relay/go.sum* ./
COPY workers/stream-relay/main.go ./

RUN mkdir -p pb && protoc --proto_path=proto \
    --go_out=pb --go_opt=paths=source_relative --go_opt=Mtv.proto=stream-relay/pb \
    --go-grpc_out=pb --go-grpc_opt=paths=source_relative --go-grpc_opt=Mtv.proto=stream-relay/pb \
    proto/tv.proto

RUN go mod tidy
RUN CGO_ENABLED=0 go build -o /stream-relay .

FROM alpine:3.20
RUN apk add --no-cache ffmpeg ca-certificates
COPY --from=builder /stream-relay /usr/local/bin/stream-relay
EXPOSE 50052
CMD ["stream-relay"]
