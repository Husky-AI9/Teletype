// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { createBrowserMic, micErrorMessage, MIC_CONSTRAINTS, MIC_MESSAGES, type MicEnv } from './mic';

function fakeEnv(opts: { fail?: Error } = {}) {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] };
  const port: { onmessage: ((e: { data: Float32Array }) => void) | null } = { onmessage: null };
  const connections: string[] = [];
  const ctx = {
    sampleRate: 48000,
    state: 'running',
    destination: { name: 'destination' },
    audioWorklet: { addModule: vi.fn(async () => {}) },
    createMediaStreamSource: vi.fn(() => ({ connect: (n: { name: string }) => connections.push(`source->${n.name}`), disconnect: vi.fn() })),
    createGain: vi.fn(() => ({ name: 'gain', gain: { value: 1 }, connect: (n: { name: string }) => connections.push(`gain->${n.name}`), disconnect: vi.fn() })),
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  };
  const node = { name: 'worklet', port, connect: (n: { name: string }) => connections.push(`worklet->${n.name}`), disconnect: vi.fn() };
  const getUserMedia = vi.fn(async () => {
    if (opts.fail) throw opts.fail;
    return stream;
  });
  const env: MicEnv = {
    getUserMedia: getUserMedia as unknown as MicEnv['getUserMedia'],
    createContext: () => ctx as unknown as AudioContext,
    createWorkletNode: () => node as unknown as AudioWorkletNode,
    workletUrl: 'mic-worklet.js',
  };
  return { env, track, port, ctx, getUserMedia, connections };
}

const named = (name: string) => Object.assign(new Error(name), { name });

describe('browser microphone', () => {
  it('asks for the microphone with echo cancellation, noise suppression and auto gain all off', async () => {
    const f = fakeEnv();
    await createBrowserMic(f.env).start(() => {});
    expect(f.getUserMedia).toHaveBeenCalledWith(MIC_CONSTRAINTS);
    expect(MIC_CONSTRAINTS).toEqual({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      video: false,
    });
  });

  it('loads the worklet, reports the capture rate and passes blocks on', async () => {
    const f = fakeEnv();
    const got: Float32Array[] = [];
    const h = await createBrowserMic(f.env).start((x) => got.push(x));
    expect(f.ctx.audioWorklet.addModule).toHaveBeenCalledWith('mic-worklet.js');
    expect(h.sampleRate).toBe(48000);
    f.port.onmessage!({ data: new Float32Array([0.1, 0.2]) });
    expect(got).toHaveLength(1);
  });

  it('never plays the microphone: the worklet reaches the speakers only through a zero gain', async () => {
    const f = fakeEnv();
    await createBrowserMic(f.env).start(() => {});
    expect(f.connections).toEqual(['source->worklet', 'worklet->gain', 'gain->destination']);
    const gain = f.ctx.createGain.mock.results[0].value as { gain: { value: number } };
    expect(gain.gain.value).toBe(0);
  });

  it('stop() stops every track, closes the audio graph and passes no more blocks', async () => {
    const f = fakeEnv();
    const got: Float32Array[] = [];
    const h = await createBrowserMic(f.env).start((x) => got.push(x));
    h.stop();
    expect(f.track.stop).toHaveBeenCalled();
    expect(f.ctx.close).toHaveBeenCalled();
    f.port.onmessage?.({ data: new Float32Array(4) });
    expect(got).toHaveLength(0);
  });

  it('a failed start leaves no microphone track running', async () => {
    const f = fakeEnv();
    f.ctx.audioWorklet.addModule.mockRejectedValueOnce(new Error('no worklet'));
    await expect(createBrowserMic(f.env).start(() => {})).rejects.toThrow();
    expect(f.track.stop).toHaveBeenCalled();
    expect(f.ctx.close).toHaveBeenCalled();
  });

  it('turns errors into plain words', () => {
    expect(micErrorMessage(named('NotAllowedError'))).toBe(MIC_MESSAGES.blocked);
    expect(micErrorMessage(named('SecurityError'))).toBe(MIC_MESSAGES.blocked);
    expect(micErrorMessage(named('NotFoundError'))).toBe(MIC_MESSAGES.noMic);
    expect(micErrorMessage(named('OverconstrainedError'))).toBe(MIC_MESSAGES.noMic);
    expect(micErrorMessage(new Error('anything'))).toBe(MIC_MESSAGES.failed);
    expect(micErrorMessage('weird')).toBe(MIC_MESSAGES.failed);
    expect(MIC_MESSAGES.blocked).toBe('Microphone access is blocked. To listen, allow the microphone for this site in your browser settings, then press Listen again.');
  });

  it('a browser without microphone support fails with the plain message', async () => {
    const f = fakeEnv();
    const mic = createBrowserMic({ ...f.env, getUserMedia: undefined });
    await expect(mic.start(() => {})).rejects.toMatchObject({ name: 'NotSupportedError' });
  });
});
