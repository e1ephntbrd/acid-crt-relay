class CrtAudioEngine {
    constructor() {
        this.ctx = null;
        this.staticGain = null;
        this.isMuted = false;
    }

    init() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume();
            return;
        }

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();

        // 1. Постійний буфер білого шуму для ефірних перешкод
        const bufferSize = this.ctx.sampleRate * 2;
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const whiteNoise = this.ctx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        whiteNoise.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1100;

        this.staticGain = this.ctx.createGain();
        this.staticGain.gain.value = 0.0;

        whiteNoise.connect(filter);
        filter.connect(this.staticGain);
        this.staticGain.connect(this.ctx.destination);
        whiteNoise.start();

        // 2. Легкий 60Hz гул американського лампового трансформатора
        const humOsc = this.ctx.createOscillator();
        const humGain = this.ctx.createGain();
        humOsc.type = 'sawtooth';
        humOsc.frequency.value = 60;
        humGain.gain.value = 0.008;

        const humFilter = this.ctx.createBiquadFilter();
        humFilter.type = 'lowpass';
        humFilter.frequency.value = 140;

        humOsc.connect(humFilter);
        humFilter.connect(humGain);
        humGain.connect(this.ctx.destination);
        humOsc.start();
    }

    // Механічний клац реле при повороті ручки
    playKnobClick(heavy = false) {
        this.init();
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(heavy ? 180 : 280, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.035);

        gain.gain.setValueAtTime(heavy ? 0.35 : 0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.04);
    }

    // Гучність шипіння залежно від каналу (на 3-му каналі гучніше)
    setStaticLevel(isStaticChannel) {
        if (!this.ctx || !this.staticGain) return;
        const targetGain = isStaticChannel ? 0.06 : 0.004;
        this.staticGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
    }
}

export const crtAudio = new CrtAudioEngine();
