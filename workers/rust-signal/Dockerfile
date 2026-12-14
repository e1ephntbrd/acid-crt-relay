FROM rust:1.88-slim AS builder

RUN apt-get update && apt-get install -y protobuf-compiler && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app
COPY proto ./proto
COPY workers/rust-signal/Cargo.toml ./
COPY workers/rust-signal/build.rs ./
COPY workers/rust-signal/src ./src

RUN cargo build --release

FROM debian:bookworm-slim
COPY --from=builder /usr/src/app/target/release/rust-signal /usr/local/bin/rust-signal
EXPOSE 50051
CMD ["rust-signal"]
