/**
 * Live Luyện transcription AudioWorklet (v1.30, ticket #112).
 *
 * Dependency-free by design: AudioWorklet modules load outside the page's
 * normal module graph. Convert the mono Float32 microphone signal to signed
 * 16-bit little-endian PCM and post one ~100 ms chunk (1,600 samples at
 * 16 kHz) per message, transferring the buffer so the audio thread never
 * retains it.
 */

const CHUNK_SAMPLES = 1600;

class LiveTranscribeProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Int16Array(CHUNK_SAMPLES);
    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    const channel = input && input[0];
    if (!channel) {
      return true;
    }

    for (let index = 0; index < channel.length; index += 1) {
      const sample = Math.max(-1, Math.min(1, channel[index]));
      // Standard signed 16-bit conversion: negative full scale is -0x8000.
      this.chunk[this.offset] =
        sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      this.offset += 1;

      if (this.offset === CHUNK_SAMPLES) {
        const ready = this.chunk;
        this.port.postMessage(ready.buffer, [ready.buffer]);
        this.chunk = new Int16Array(CHUNK_SAMPLES);
        this.offset = 0;
      }
    }

    return true;
  }
}

registerProcessor('riff-live-transcribe', LiveTranscribeProcessor);
