# 📺 Acid CRT Relay

Polyglot real-time procedural & live-relayed acid CRT television powered by **Rust** and **Go** gRPC workers, bridged via a **PHP Swoole** coroutine WebSocket gateway to a pure **Vanilla JS** vintage HUD.

![Rust](https://img.shields.io/badge/Rust-1.82+-DEA584?style=for-the-badge&logo=rust&logoColor=black)
![Go](https://img.shields.io/badge/Go-1.23+-00ADD8?style=for-the-badge&logo=go&logoColor=white)
![PHP Swoole](https://img.shields.io/badge/PHP_Swoole-Coroutine-777BB4?style=for-the-badge&logo=php&logoColor=white)
![gRPC](https://img.shields.io/badge/gRPC-HTTP%2F2_Stream-244C5A?style=for-the-badge&logo=google&logoColor=white)
![Protobuf](https://img.shields.io/badge/Protobuf-v3-4285F4?style=for-the-badge&logo=protocolbuffers&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-Canvas_%2B_WebAudio-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![License: MIT](https://img.shields.io/badge/License-MIT-00FF66?style=for-the-badge)

## 🎬 Preview

![Acid CRT Relay Preview](./preview/crt.gif)

## 🚀 Architecture & Topology

**Acid CRT Relay** demonstrates low-latency binary frame streaming across polyglot services:

* **Rust Signal Worker (`tonic` + `tokio`):** Synthesizes raw `320x240` RGBA pixel buffers at ~30 FPS for procedural channels (`CH 01–03`).
* **Go Stream Relay (`grpc-go` + `FFmpeg`):** Maintains a warm background HLS tuner with a ring buffer, transcoding live feeds (`CH 04`) into vintage-degraded MJPEG frames (`~6–8 KB/frame`) for instant channel switching.
* **PHP Swoole Gateway:** Serves static frontend assets and bridges browser WebSocket sessions to Rust HTTP/2 gRPC streams using lightweight coroutines.
* **Vintage CRT Frontend:** Renders binary `ArrayBuffer` frames onto an HTML5 `<canvas>` wrapped in a CSS CRT cabinet, paired with procedural Web Audio API relay clicks and transformer hum.

```mermaid
flowchart TD
    subgraph Client ["Browser"]
        HUD["🖥️ <b>Vintage CRT HUD</b><br/><i>Canvas + Web Audio</i>"]
    end

    subgraph Gateway ["Gateway Layer"]
        PHP["🐘 <b>PHP Swoole Coroutine Gateway</b><br/><i>Static Server + Dynamic gRPC Router</i>"]
    end

    subgraph Workers ["Polyglot Media & Compute Workers"]
        RUST["🦀 <b>Rust Signal Generator (tonic)</b><br/><i>CH 01–03: 320x240 RGBA Procedural Engine</i>"]
        GO["🐹 <b>Go Stream Relay (grpc-go + FFmpeg)</b><br/><i>CH 04: Hot HLS Tuner & MJPEG Ring Buffer</i>"]
    end

    HUD -- "WebSocket<br/><code>ws://localhost:8080/ws</code>" --> PHP
    PHP -- "gRPC Server Stream (CH 1–3)<br/><code>rust-signal:50051</code>" --> RUST
    PHP -- "gRPC Server Stream (CH 4)<br/><code>stream-relay:50052</code>" --> GO

    style HUD fill:#1a1a1a,stroke:#00ff66,color:#00ff66
    style PHP fill:#232531,stroke:#777bb4,color:#ffffff
    style RUST fill:#2b1e16,stroke:#dea584,color:#ffffff
    style GO fill:#102a33,stroke:#00add8,color:#ffffff
```

## 📐 Signal Generation Models

Normalized screen coordinates $(x_n, y_n) \in [-0.5, 0.5]$ are evaluated per frame $t = 0.08 \cdot f \cdot \text{frame}$ using frequency $f$ and phase shift $\phi$:

* **CH 01 — Acid Plasma:** Multi-wave interference mapped across RGB phase offsets ($0, \frac{2\pi}{3}, \frac{4\pi}{3}$):
  $$v = \frac{\sin(10 f x_n + t) + \cos(10 f y_n + 0.7t) + \sin(8 f (x_n + y_n) + t)}{3}$$
* **CH 02 — Hypno Tunnel:** Polar reciprocal distortion using radial distance $r = \sqrt{x_n^2 + y_n^2}$ and angle $\theta = \operatorname{atan2}(y_n, x_n)$:
  $$w = \sin\left(\frac{f}{r} - 2t + 3\theta\right)$$
* **CH 03 — Chromatic Static:** Deterministic integer avalanche hashing per pixel $(x, y, \text{frame})$ producing high-frequency analog snow.
* **CH 04 — Live HLS Relay (Go + FFmpeg):**
  * **Hot Broadcaster & Ring Buffer:** A persistent background goroutine keeps the external `.m3u8` stream warm and buffers **120 frames (~5 seconds)** in a Go channel to absorb HLS chunk download jitter, while a strict `time.Ticker` paces delivery at **24 FPS** with instant (`0 ms`) channel switching.
  * **Vintage Degradation & MJPEG Compression:** `FFmpeg` downsamples incoming frames to `160×120` (bilinear), upscales back to `320×240` (`nearest-neighbor`) for an authentic retro pixel grid, injects analog noise, and encodes to **MJPEG (`-q:v 14`)**—cutting gRPC/WebSocket payload size by **~40×** (`307 KB` raw RGBA → `~6–8 KB` JPEG per frame) for hardware-accelerated `createImageBitmap()` rendering.

## 🛠 Quick Start

Only **Docker** and **Make** are required on the host machine.

```bash
git clone https://github.com/e1ephntbrd/acid-crt-relay.git
cd acid-crt-relay
make build
```

Open **`http://localhost:8080`** and click the rotary knobs (`CHANNEL`, `V-HOLD / FREQ`, `HUE / PHASE`) to tune the signal.

### Configuration (`docker-compose.yml`)

The Go worker (`stream-relay`) supports primary and fallback live HLS playlists via environment variables:

* `STREAM_URL` — Primary `.m3u8` stream URL
* `FALLBACK_STREAM_URL` — Backup `.m3u8` stream URL if the primary feed is unreachable

### Makefile Commands

* `make build` — Build images from scratch and start the cluster
* `make up` — Start containers in detached mode
* `make logs` — Follow live logs from Rust, Go, and Swoole services
* `make restart` — Restart active containers
* `make down` — Stop and remove containers
* `make clean` — Purge containers, networks, and volumes

## 📜 License

Distributed under the **MIT License**. See `LICENSE` for more information.
