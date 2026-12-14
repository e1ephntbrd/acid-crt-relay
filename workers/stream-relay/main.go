package main

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	pb "stream-relay/pb"

	"google.golang.org/grpc"
)

const (
	width      = 320
	height     = 240
	targetFPS  = 24
	bufferSize = 120 // 5 секунд запасу кадрів для поглинання затримок HLS
	prebufLen  = 36  // 1.5 сек пребуфера набирається лише 1 раз при старті контейнера!
)

type relayServer struct {
	pb.UnimplementedSignalGeneratorServer

	mu          sync.RWMutex
	cachedURL   string
	lastChecked time.Time

	frameMu     sync.RWMutex
	latestFrame []byte
	frameSeq    uint64
}

func (s *relayServer) resolveStreamURL() string {
	s.mu.RLock()
	if s.cachedURL != "" && time.Since(s.lastChecked) < 60*time.Second {
		u := s.cachedURL
		s.mu.RUnlock()
		return u
	}
	s.mu.RUnlock()

	s.mu.Lock()
	defer s.mu.Unlock()

	if s.cachedURL != "" && time.Since(s.lastChecked) < 60*time.Second {
		return s.cachedURL
	}

	const defaultFallback = "https://d03ae6b5c6724c24867e97a3dc04934a.mediatailor.us-west-2.amazonaws.com/v1/master/ba62fe743df0fe93366eba3a257d792884136c7f/LINEAR-1026-WORBBRPTFAST-WHALETVPLUS/1026/hls/master/playlist.m3u8"

	var candidates []string
	if envURL := strings.TrimSpace(os.Getenv("STREAM_URL")); envURL != "" {
		candidates = append(candidates, envURL)
	}
	if fallbackEnv := strings.TrimSpace(os.Getenv("FALLBACK_STREAM_URL")); fallbackEnv != "" {
		candidates = append(candidates, fallbackEnv)
	}
	candidates = append(candidates, defaultFallback)

	client := &http.Client{Timeout: 3 * time.Second}

	for _, url := range candidates {
		resp, err := client.Get(url)
		if err != nil {
			continue
		}
		header := make([]byte, 64)
		n, _ := io.ReadFull(resp.Body, header)
		resp.Body.Close()

		if resp.StatusCode == http.StatusOK && strings.Contains(string(header[:n]), "#EXTM3U") {
			s.cachedURL = url
			s.lastChecked = time.Now()
			return url
		}
	}

	s.cachedURL = defaultFallback
	s.lastChecked = time.Now()
	return defaultFallback
}

// startBackgroundTuner тримає ефір постійно прогрітим у пам'яті, щоб перемикання на CH 4 було миттєвим
func (s *relayServer) startBackgroundTuner(ctx context.Context) {
	framesCh := make(chan []byte, bufferSize)

	go func() {
		soi := []byte{0xFF, 0xD8}
		eoi := []byte{0xFF, 0xD9}

		for {
			if ctx.Err() != nil {
				return
			}

			targetURL := s.resolveStreamURL()
			log.Printf("Background tuner locked onto: %s", targetURL)

			vf := fmt.Sprintf(
				"fps=%d,scale=160:120:flags=bilinear,scale=%d:%d:flags=neighbor,noise=alls=12:allf=t,eq=saturation=0.85:contrast=1.1",
				targetFPS, width, height,
			)

			cmd := exec.CommandContext(
				ctx,
				"ffmpeg",
				"-loglevel", "error",
				"-reconnect", "1",
				"-reconnect_streamed", "1",
				"-reconnect_delay_max", "3",
				"-i", targetURL,
				"-map", "0:v:4",
				"-vf", vf,
				"-f", "image2pipe",
				"-c:v", "mjpeg",
				"-q:v", "14",
				"pipe:1",
			)

			stdout, err := cmd.StdoutPipe()
			if err != nil {
				time.Sleep(500 * time.Millisecond)
				continue
			}

			if err := cmd.Start(); err != nil {
				time.Sleep(500 * time.Millisecond)
				continue
			}

			var acc bytes.Buffer
			tmp := make([]byte, 16384)

			for {
				n, err := stdout.Read(tmp)
				if n > 0 {
					acc.Write(tmp[:n])

					for {
						data := acc.Bytes()
						startIdx := bytes.Index(data, soi)
						if startIdx == -1 {
							acc.Reset()
							break
						}
						if startIdx > 0 {
							acc.Next(startIdx)
							data = acc.Bytes()
						}
						endIdx := bytes.Index(data[2:], eoi)
						if endIdx == -1 {
							break
						}

						frameLen := endIdx + 4
						jpegFrame := make([]byte, frameLen)
						copy(jpegFrame, data[:frameLen])
						acc.Next(frameLen)

						select {
						case framesCh <- jpegFrame:
						case <-ctx.Done():
							_ = cmd.Process.Kill()
							_ = cmd.Wait()
							return
						}
					}
				}
				if err != nil {
					break
				}
			}

			if cmd.Process != nil {
				_ = cmd.Process.Kill()
			}
			_ = cmd.Wait()
			time.Sleep(300 * time.Millisecond)
		}
	}()

	// Набираємо початковий пребуфер лише 1 раз при старті сервісу
	var prebuffer [][]byte
	for len(prebuffer) < prebufLen {
		f := <-framesCh
		prebuffer = append(prebuffer, f)
	}

	ticker := time.NewTicker(time.Second / targetFPS)
	defer ticker.Stop()

	publish := func(jpeg []byte) {
		s.frameMu.Lock()
		s.latestFrame = jpeg
		s.frameSeq++
		s.frameMu.Unlock()
	}

	for _, f := range prebuffer {
		<-ticker.C
		publish(f)
	}

	for {
		<-ticker.C
		select {
		case jpeg := <-framesCh:
			publish(jpeg)
		default:
		}
	}
}

func (s *relayServer) TuneChannel(req *pb.TuneRequest, stream pb.SignalGenerator_TuneChannelServer) error {
	log.Printf("Client tuned to CH %d (instant switch)", req.ChannelId)

	var lastSentSeq uint64
	var frameNum uint64

	// 1. Миттєво (за 0 мс) віддаємо поточний кадр з пам'яті, щоб екран засвітився одразу
	s.frameMu.RLock()
	initialFrame := s.latestFrame
	lastSentSeq = s.frameSeq
	s.frameMu.RUnlock()

	if len(initialFrame) > 0 {
		if err := stream.Send(&pb.VideoFrame{
			Width:       width,
			Height:      height,
			JpegData:    initialFrame,
			FrameNumber: frameNum,
		}); err != nil {
			return err
		}
		frameNum++
	}

	// 2. Далі роздаємо свіжі кадри в реальному часі без очікування пребуфера
	ticker := time.NewTicker(time.Second / (targetFPS * 2))
	defer ticker.Stop()

	for {
		select {
		case <-stream.Context().Done():
			log.Printf("Client disconnected from CH %d", req.ChannelId)
			return nil
		case <-ticker.C:
			s.frameMu.RLock()
			seq := s.frameSeq
			jpeg := s.latestFrame
			s.frameMu.RUnlock()

			if seq != lastSentSeq && len(jpeg) > 0 {
				lastSentSeq = seq
				if err := stream.Send(&pb.VideoFrame{
					Width:       width,
					Height:      height,
					JpegData:    jpeg,
					FrameNumber: frameNum,
				}); err != nil {
					return err
				}
				frameNum++
			}
		}
	}
}

func main() {
	lis, err := net.Listen("tcp", ":50052")
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}

	srv := &relayServer{}
	go srv.startBackgroundTuner(context.Background())

	grpcServer := grpc.NewServer()
	pb.RegisterSignalGeneratorServer(grpcServer, srv)

	log.Printf("Go Stream Relay listening on :50052 (hot tuner enabled)")
	if err := grpcServer.Serve(lis); err != nil {
		log.Fatalf("Failed to serve: %v", err)
	}
}
