<?php

declare(strict_types=1);

require_once __DIR__ . '/../vendor/autoload.php';

use Crttv\TuneRequest;
use Crttv\VideoFrame;
use Swoole\Coroutine;
use Swoole\Coroutine\Http2\Client;
use Swoole\Http\Request;
use Swoole\Http\Response;
use Swoole\WebSocket\Frame;
use Swoole\WebSocket\Server;

$server = new Server('0.0.0.0', 8080);

$server->set([
    'document_root' => '/app/public',
    'enable_static_handler' => true,
    'worker_num' => 2,
    'package_max_length' => 2 * 1024 * 1024, // 2 MB для бінарних кадрів
]);

$streams = [];

function grpcEncode(string $payload): string
{
    return pack('CN', 0, strlen($payload)) . $payload;
}

function startGrpcStream(Server $server, int $fd, array $params, array &$streams): void
{
    $streamId = uniqid('stream_', true);
    $streams[$fd] = $streamId;

    Coroutine::create(function () use ($server, $fd, $params, $streamId, &$streams) {
        $channelId = (int)($params['channel'] ?? 1);

        // Роутинг між воркерами за номером каналу
        [$host, $port] = ($channelId === 4)
            ? ['stream-relay', 50052]
            : ['rust-signal', 50051];

        $client = new Client($host, $port, false);
        $client->set([
            'timeout' => 5.0,
            'max_frame_size' => 2 * 1024 * 1024,
        ]);

        if (!$client->connect()) {
            error_log("[FD {$fd}] Connect failed: {$client->errMsg} ({$client->errCode})");
            return;
        }

        $tuneReq = new TuneRequest();
        $tuneReq->setChannelId($channelId);
        $tuneReq->setFrequency((float)($params['freq'] ?? 1.5));
        $tuneReq->setColorShift((float)($params['shift'] ?? 0.0));

        $http2Req = new Swoole\Http2\Request();
        $http2Req->method = 'POST';
        $http2Req->path = '/crttv.SignalGenerator/TuneChannel';
        $http2Req->headers = [
            'content-type' => 'application/grpc+proto',
            'te' => 'trailers',
        ];
        // Без pipeline = true, щоб відправити END_STREAM на запиті і запустити відповідь від tonic
        $http2Req->data = grpcEncode($tuneReq->serializeToString());

        $grpcStreamId = $client->send($http2Req);
        if (!$grpcStreamId) {
            error_log("[FD {$fd}] Send failed: {$client->errMsg} ({$client->errCode})");
            $client->close();
            return;
        }

        error_log("[FD {$fd}] gRPC stream #{$grpcStreamId} started (CH {$tuneReq->getChannelId()})");
        $buffer = '';

        while ($server->isEstablished($fd) && ($streams[$fd] ?? null) === $streamId) {
            $response = $client->read(1.0);
            if ($response === false) {
                // Таймаут читання (110 = ETIMEDOUT в Linux) — це нормально, чекаємо далі
                if ($client->errCode === 110 || $client->errCode === SOCKET_ETIMEDOUT) {
                    continue;
                }
                error_log("[FD {$fd}] Read stopped: {$client->errMsg} ({$client->errCode})");
                break;
            }

            if (!empty($response->headers['grpc-status']) && $response->headers['grpc-status'] !== '0') {
                error_log("[FD {$fd}] gRPC error status: {$response->headers['grpc-status']} ({$response->headers['grpc-message']})");
                break;
            }

            if (empty($response->data)) {
                continue;
            }

            $buffer .= $response->data;

            while (strlen($buffer) >= 5) {
                $header = unpack('Ccompressed/Nlength', substr($buffer, 0, 5));
                $msgLen = $header['length'];

                if (strlen($buffer) < 5 + $msgLen) {
                    break;
                }

                $rawProto = substr($buffer, 5, $msgLen);
                $buffer = substr($buffer, 5 + $msgLen);

                $videoFrame = new VideoFrame();
                $videoFrame->mergeFromString($rawProto);

                if ($server->isEstablished($fd) && ($streams[$fd] ?? null) === $streamId) {
                    if (($jpeg = $videoFrame->getJpegData()) !== '') {
                        $server->push($fd, "\x02" . $jpeg, WEBSOCKET_OPCODE_BINARY);
                    } else {
                        $server->push($fd, "\x01" . $videoFrame->getRgbaPixels(), WEBSOCKET_OPCODE_BINARY);
                    }
                }
            }
        }

        $client->close();
    });
}

$server->on('start', function (Server $server) {
    error_log('PHP Swoole CRT Gateway started on http://0.0.0');
});

$server->on('request', function (Request $request, Response $response) {
    $response->header('Content-Type', 'text/html; charset=utf-8');
    $response->sendfile('/app/public/index.html');
});

$server->on('open', function (Server $server, Request $request) use (&$streams) {
    error_log("TV connected: FD {$request->fd}");
    startGrpcStream($server, $request->fd, ['channel' => 1, 'freq' => 1.5, 'shift' => 0.0], $streams);
});

$server->on('message', function (Server $server, Frame $frame) use (&$streams) {
    $data = json_decode($frame->data, true);
    if (!is_array($data)) {
        return;
    }

    startGrpcStream($server, $frame->fd, $data, $streams);
});

$server->on('close', function (Server $server, int $fd) use (&$streams) {
    unset($streams[$fd]);
    error_log("TV disconnected: FD {$fd}");
});

$server->start();
