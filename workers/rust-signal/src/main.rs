use std::pin::Pin;
use std::time::Duration;
use tokio::sync::mpsc;
use tokio_stream::{wrappers::ReceiverStream, Stream};
use tonic::{transport::Server, Request, Response, Status};

pub mod crttv {
    tonic::include_proto!("crttv");
}

use crttv::signal_generator_server::{SignalGenerator, SignalGeneratorServer};
use crttv::{TuneRequest, VideoFrame};

const WIDTH: u32 = 320;
const HEIGHT: u32 = 240;

#[derive(Default)]
pub struct AcidSignalService;

#[tonic::async_trait]
impl SignalGenerator for AcidSignalService {
    type TuneChannelStream = Pin<Box<dyn Stream<Item = Result<VideoFrame, Status>> + Send>>;

    async fn tune_channel(
        &self,
        request: Request<TuneRequest>,
    ) -> Result<Response<Self::TuneChannelStream>, Status> {
        let req = request.into_inner();
        let (tx, rx) = mpsc::channel(4);

        tokio::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_millis(33)); // ~30 FPS
            let mut frame_num: u64 = 0;

            loop {
                interval.tick().await;
                let pixels = generate_acid_frame(
                    req.channel_id,
                    req.frequency.max(0.1),
                    req.color_shift,
                    frame_num,
                );

                let frame = VideoFrame {
                    width: WIDTH,
                    height: HEIGHT,
                    rgba_pixels: pixels,
                    frame_number: frame_num,
                    jpeg_data: Vec::new(),
                };

                if tx.send(Ok(frame)).await.is_err() {
                    // Клієнт (Swoole) закрив стрім
                    break;
                }
                frame_num += 1;
            }
        });

        Ok(Response::new(Box::pin(ReceiverStream::new(rx))))
    }
}

fn generate_acid_frame(channel: u32, freq: f32, shift: f32, frame: u64) -> Vec<u8> {
    let mut buf = vec![0u8; (WIDTH * HEIGHT * 4) as usize];
    let t = (frame as f32) * 0.08 * freq;

    for y in 0..HEIGHT {
        let ny = (y as f32) / (HEIGHT as f32) - 0.5;
        for x in 0..WIDTH {
            let nx = (x as f32) / (WIDTH as f32) - 0.5;
            let idx = ((y * WIDTH + x) * 4) as usize;

            let (r, g, b) = match channel {
                // Канал 1: Класична кислотна плазма
                1 => {
                    let v1 = (nx * 10.0 * freq + t).sin();
                    let v2 = (ny * 10.0 * freq + t * 0.7).cos();
                    let v3 = ((nx + ny) * 8.0 * freq + t).sin();
                    let v = (v1 + v2 + v3) / 3.0;
                    (
                        (((v * std::f32::consts::PI + shift).sin() + 1.0) * 127.5) as u8,
                        (((v * std::f32::consts::PI + shift + 2.09).sin() + 1.0) * 127.5) as u8,
                        (((v * std::f32::consts::PI + shift + 4.18).sin() + 1.0) * 127.5) as u8,
                    )
                }
                // Канал 2: Психоделічний гіпно-тунель
                2 => {
                    let dist = (nx * nx + ny * ny).sqrt() + 0.001;
                    let angle = ny.atan2(nx);
                    let wave = (1.0 / dist * freq - t * 2.0 + angle * 3.0).sin();
                    (
                        (((wave + shift).sin() + 1.0) * 127.5) as u8,
                        (((wave * 1.5 + shift + 1.5).cos() + 1.0) * 127.5) as u8,
                        (((1.0 - wave.abs()) * 255.0) as u8),
                    )
                }
                // Канал 3 (або дефолт): Кольоровий білий шум ("сніг" без сигналу)
                _ => {
                    let seed = (x.wrapping_mul(374761393))
                        .wrapping_add(y.wrapping_mul(668265263))
                        .wrapping_add((frame as u32).wrapping_mul(1442695041));
                    let hash = (seed ^ (seed >> 13)).wrapping_mul(1274126177);
                    let luma = (hash >> 24) as u8;
                    (luma, luma.wrapping_add((shift * 40.0) as u8), 255 - luma)
                }
            };

            buf[idx] = r;
            buf[idx + 1] = g;
            buf[idx + 2] = b;
            buf[idx + 3] = 255; // Alpha
        }
    }
    buf
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let addr = "0.0.0.0:50051".parse()?;
    println!("Rust Acid Signal Generator listening on {}", addr);

    Server::builder()
        .add_service(SignalGeneratorServer::new(AcidSignalService::default()))
        .serve(addr)
        .await?;

    Ok(())
}
