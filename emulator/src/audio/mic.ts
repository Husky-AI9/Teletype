// The microphone for Listen mode (fsk-modem-stream design.md, Decision 8).
// getUserMedia with all voice processing off (audio-path.md), captured by an
// AudioWorklet. Audio stays in memory: blocks go straight to the decoder, and
// nothing is stored, played back or sent.

export interface MicHandle {
  /** The capture sample rate (the AudioContext's). */
  sampleRate: number;
  /** Stop every track and close the audio graph. */
  stop(): void;
}

export interface MicSource {
  start(onChunk: (samples: Float32Array) => void): Promise<MicHandle>;
}

export const MIC_CONSTRAINTS = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  video: false,
} as const satisfies MediaStreamConstraints;

export const MIC_MESSAGES = {
  blocked: 'Microphone access is blocked. To listen, allow the microphone for this site in your browser settings, then press Listen again.',
  noMic: 'No microphone was found. Connect one, then press Listen again.',
  failed: 'This browser could not start the microphone.',
} as const;

/** One plain sentence for a failed start. */
export function micErrorMessage(err: unknown): string {
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return MIC_MESSAGES.blocked;
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return MIC_MESSAGES.noMic;
  return MIC_MESSAGES.failed;
}

/** The browser pieces the microphone needs, injectable for tests. */
export interface MicEnv {
  getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream>;
  createContext: () => AudioContext;
  createWorkletNode: (ctx: AudioContext) => AudioWorkletNode;
  workletUrl: string;
}

const WORKLET_NAME = 'tt-mic-capture';

export function browserMicEnv(): MicEnv {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  return {
    getUserMedia: md?.getUserMedia ? (c) => md.getUserMedia(c) : undefined,
    createContext: () => new AudioContext(),
    createWorkletNode: (ctx) => new AudioWorkletNode(ctx, WORKLET_NAME, { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 }),
    workletUrl: new URL('./mic-worklet.js', import.meta.url).href,
  };
}

export function createBrowserMic(env: MicEnv = browserMicEnv()): MicSource {
  return {
    async start(onChunk) {
      // No AudioWorklet support shows up below as a failed start (plain "could not start" message).
      if (!env.getUserMedia) {
        throw Object.assign(new Error('microphone not supported'), { name: 'NotSupportedError' });
      }
      const stream = await env.getUserMedia(MIC_CONSTRAINTS);
      let ctx: AudioContext | null = null;
      let live = true;
      const stop = () => {
        live = false;
        for (const t of stream.getTracks()) t.stop();
        void ctx?.close().catch(() => {});
      };
      try {
        ctx = env.createContext();
        await ctx.audioWorklet.addModule(env.workletUrl);
        const source = ctx.createMediaStreamSource(stream);
        const node = env.createWorkletNode(ctx);
        node.port.onmessage = (e: MessageEvent<Float32Array>) => {
          if (live) onChunk(e.data);
        };
        // The graph must reach the destination to be pulled, but nothing is heard.
        const mute = ctx.createGain();
        mute.gain.value = 0;
        source.connect(node);
        node.connect(mute);
        mute.connect(ctx.destination);
        if (ctx.state !== 'running') await ctx.resume();
        return { sampleRate: ctx.sampleRate, stop };
      } catch (err) {
        stop();
        throw err;
      }
    },
  };
}
