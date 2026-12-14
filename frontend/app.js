import { crtAudio } from './audio.js';

const WIDTH = 320;
const HEIGHT = 240;

const CHANNELS = [
    { id: 1, name: '01 PLASMA' },
    { id: 2, name: '02 TUNNEL' },
    { id: 3, name: '03 STATIC' },
    { id: 4, name: '04 LIVE' },
];

const FREQ_STEPS = [0.8, 1.5, 2.4, 3.6, 4.8];
const HUE_STEPS = [0.0, 1.2, 2.5, 3.8, 5.1];

const state = {
    channelIdx: 0,
    freqIdx: 1,
    hueIdx: 0,
};

const canvas = document.getElementById('crt-screen');
const ctx = canvas.getContext('2d');
const osd = document.getElementById('osd-overlay');
const led = document.getElementById('power-led');
const statusText = document.getElementById('conn-status');

const knobChannel = document.getElementById('knob-channel');
const knobFreq = document.getElementById('knob-freq');
const knobHue = document.getElementById('knob-hue');

const labelChannel = document.getElementById('label-channel');
const labelFreq = document.getElementById('label-freq');
const labelHue = document.getElementById('label-hue');

let ws = null;
let osdTimer = null;

function showOsd(text) {
    osd.textContent = text;
    osd.classList.add('visible');
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => osd.classList.remove('visible'), 1800);
}

function sendTuneState() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const channel = CHANNELS[state.channelIdx];
    const freq = FREQ_STEPS[state.freqIdx];
    const shift = HUE_STEPS[state.hueIdx];

    ws.send(JSON.stringify({
        channel: channel.id,
        freq,
        shift,
    }));
}

function updateKnobsUi() {
    const channel = CHANNELS[state.channelIdx];
    const freq = FREQ_STEPS[state.freqIdx];
    const shift = HUE_STEPS[state.hueIdx];

    knobChannel.style.transform = `rotate(${state.channelIdx * 65 - 65}deg)`;
    knobFreq.style.transform = `rotate(${state.freqIdx * 55 - 110}deg)`;
    knobHue.style.transform = `rotate(${state.hueIdx * 55 - 110}deg)`;

    labelChannel.textContent = channel.name;
    labelFreq.textContent = `${freq.toFixed(1)} Hz`;
    labelHue.textContent = `${shift.toFixed(1)} rad`;
}

knobChannel.addEventListener('click', () => {
    state.channelIdx = (state.channelIdx + 1) % CHANNELS.length;
    crtAudio.playKnobClick(true); // Важкий клац перемикача каналів
    crtAudio.setStaticLevel(CHANNELS[state.channelIdx].id === 3);
    updateKnobsUi();
    showOsd(`CH 0${CHANNELS[state.channelIdx].id}`);
    sendTuneState();
});

knobFreq.addEventListener('click', () => {
    state.freqIdx = (state.freqIdx + 1) % FREQ_STEPS.length;
    crtAudio.playKnobClick(false); // Легший клац потенціометра
    updateKnobsUi();
    showOsd(`FREQ ${FREQ_STEPS[state.freqIdx].toFixed(1)}`);
    sendTuneState();
});

knobHue.addEventListener('click', () => {
    state.hueIdx = (state.hueIdx + 1) % HUE_STEPS.length;
    crtAudio.playKnobClick(false); // Легший клац потенціометра
    updateKnobsUi();
    showOsd(`HUE ${HUE_STEPS[state.hueIdx].toFixed(1)}`);
    sendTuneState();
});

function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws`);
    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
        led.classList.add('on');
        statusText.textContent = 'SIGNAL LOCKED';
        showOsd('CH 01');
        sendTuneState();
    };

    ws.onmessage = async (event) => {
        if (!(event.data instanceof ArrayBuffer)) return;

        const view = new Uint8Array(event.data);
        if (view.length < 2) return;

        const frameType = view[0];
        const payload = view.subarray(1);

        if (frameType === 0x01) {
            // Канали 1-3: сирий RGBA з Rust (307200 байт)
            if (payload.byteLength !== WIDTH * HEIGHT * 4) return;
            const imgData = new ImageData(
                new Uint8ClampedArray(payload.buffer, payload.byteOffset, payload.byteLength),
                WIDTH,
                HEIGHT
            );
            ctx.putImageData(imgData, 0, 0);
        } else if (frameType === 0x02) {
            // Канал 4: стиснений JPEG з Go (~6-8 КБ)
            const blob = new Blob([payload], { type: 'image/jpeg' });
            const bitmap = await createImageBitmap(blob);
            ctx.drawImage(bitmap, 0, 0, WIDTH, HEIGHT);
            bitmap.close();
        }
    };

    ws.onclose = () => {
        led.classList.remove('on');
        statusText.textContent = 'NO SIGNAL...';
        setTimeout(connect, 1500);
    };
}

updateKnobsUi();
connect();
