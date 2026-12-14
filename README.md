# 📺 Acid CRT Relay

Real-time procedural acid CRT television powered by a **Rust** gRPC signal generator, bridged via a **PHP Swoole** coroutine WebSocket gateway to a pure **Vanilla JS** vintage HUD.

![Rust](https://img.shields.io/badge/Rust-1.82+-DEA584?style=for-the-badge&logo=rust&logoColor=black)
![PHP Swoole](https://img.shields.io/badge/PHP_Swoole-Coroutine-777BB4?style=for-the-badge&logo=php&logoColor=white)
![gRPC](https://img.shields.io/badge/gRPC-HTTP%2F2_Stream-244C5A?style=for-the-badge&logo=google&logoColor=white)
![Protobuf](https://img.shields.io/badge/Protobuf-v3-4285F4?style=for-the-badge&logo=protocolbuffers&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-Canvas_%2B_WebAudio-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![License: MIT](https://img.shields.io/badge/License-MIT-00FF66?style=for-the-badge)

## 🎬 Preview

![Acid CRT Relay Preview](./preview/crt.gif)

## 🚀 Architecture & Topology

**Acid CRT Relay** demonstrates low-latency binary frame streaming across polyglot services:

* **Rust Signal Worker (`tonic` + `tokio`):** Synthesizes raw `320x240` RGBA pixel buffers at ~30 FPS over server-streaming gRPC.
* **PHP Swoole Gateway:** Serves static frontend assets and bridges browser WebSocket sessions to Rust HTTP/2 gRPC streams using lightweight coroutines.
* **Vintage CRT Frontend:** Renders binary `ArrayBuffer` frames onto an HTML5 `<canvas>` wrapped in a CSS CRT cabinet, paired with procedural Web Audio API relay clicks and transformer hum.

```mermaid
flowchart TD
    subgraph Client ["Browser"]
        HUD["🖥️ <b>Vintage CRT HUD</b><br/><i>Canvas + Web Audio</i>"]
    end

    subgraph Gateway ["Gateway Layer"]
        PHP["🐘 <b>PHP Swoole Coroutine Gateway</b><br/><i>Static Server + HTTP/2 gRPC Bridge</i>"]
    end

    subgraph Engine ["Compute Worker"]
        RUST["🦀 <b>Rust Signal Generator (tonic)</b><br/><i>320x240 RGBA Procedural Pixel Engine</i>"]
    end

    HUD -- "WebSocket<br/><code>ws://localhost:8080/ws</code>" --> PHP
    PHP -- "gRPC Server Stream<br/><code>:50051</code>" --> RUST

    style HUD fill:#1a1a1a,stroke:#00ff66,color:#00ff66
    style PHP fill:#232531,stroke:#777bb4,color:#ffffff
    style RUST fill:#2b1e16,stroke:#dea584,color:#ffffff
```

## 📐 Signal Generation Models

Normalized screen coordinates $(x_n, y_n) \in [-0.5, 0.5]$ are evaluated per frame $t = 0.08 \cdot f \cdot \text{frame}$ using frequency $f$ and phase shift $\phi$:

* **CH 01 — Acid Plasma:** Multi-wave interference mapped across RGB phase offsets ($0, \frac{2\pi}{3}, \frac{4\pi}{3}$):
  $$v = \frac{\sin(10 f x_n + t) + \cos(10 f y_n + 0.7t) + \sin(8 f (x_n + y_n) + t)}{3}$$
* **CH 02 — Hypno Tunnel:** Polar reciprocal distortion using radial distance $r = \sqrt{x_n^2 + y_n^2}$ and angle $\theta = \operatorname{atan2}(y_n, x_n)$:
  $$w = \sin\left(\frac{f}{r} - 2t + 3\theta\right)$$
* **CH 03 — Chromatic Static:** Deterministic integer avalanche hashing per pixel $(x, y, \text{frame})$ producing high-frequency analog snow.

## 🛠 Quick Start

Only **Docker** and **Make** are required on the host machine.

```bash
git clone https://github.com
cd acid-crt-relay
make build
```

Open **`http://localhost:8080`** and click the rotary knobs (`CHANNEL`, `V-HOLD / FREQ`, `HUE / PHASE`) to tune the signal.

### Makefile Commands

* `make build` — Build images from scratch and start the cluster
* `make up` — Start containers in detached mode
* `make logs` — Follow live logs from Rust and Swoole services
* `make restart` — Restart active containers
* `make down` — Stop and remove containers
* `make clean` — Purge containers, networks, and volumes

## 📜 License

Distributed under the **MIT License**. See `LICENSE` for more information.
