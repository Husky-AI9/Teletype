// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { WebAudioSink, type AudioContextLike } from './webAudioSink';

function mockContext(state: 'running' | 'suspended' = 'running') {
  const started: Array<{ at: number; length: number; rate: number }> = [];
  let resumed = 0;
  const ctx: AudioContextLike & { started: typeof started; resumes: () => number } = {
    state,
    currentTime: 10,
    destination: {},
    resume: async () => { resumed++; (ctx as { state: string }).state = 'running'; },
    createBuffer: (_ch: number, length: number, rate: number) => ({
      length, sampleRate: rate,
      copyToChannel: () => {},
    }),
    createBufferSource: () => {
      const src = {
        buffer: null as null | { length: number; sampleRate: number },
        connect: () => {},
        start: (at: number) => { started.push({ at, length: src.buffer!.length, rate: src.buffer!.sampleRate }); },
      };
      return src;
    },
    createGain: () => ({ gain: { value: 1 }, connect: () => {} }),
    started,
    resumes: () => resumed,
  };
  return ctx;
}

describe('WebAudioSink', () => {
  it('creates no AudioContext until enable() is called from a user gesture', () => {
    let created = 0;
    const sink = new WebAudioSink(() => { created++; return mockContext(); });
    sink.play(new Float32Array(10), 48000, 0);
    expect(created).toBe(0);
    expect(sink.status).toBe('waiting');
  });

  it('schedules each segment at currentTime + delay, at the line\u2019s sample rate', () => {
    const ctx = mockContext();
    const sink = new WebAudioSink(() => ctx);
    sink.enable();
    sink.play(new Float32Array(480), 48000, 0);
    sink.play(new Float32Array(960), 48000, 0.01);
    expect(ctx.started).toEqual([
      { at: 10, length: 480, rate: 48000 },
      { at: 10.01, length: 960, rate: 48000 },
    ]);
    expect(sink.status).toBe('on');
  });

  it('plays nothing while tones are off, and resumes when they are turned back on', () => {
    const ctx = mockContext();
    const sink = new WebAudioSink(() => ctx);
    sink.enable();
    sink.setTones(false);
    sink.play(new Float32Array(10), 48000, 0);
    expect(ctx.started).toHaveLength(0);
    expect(sink.status).toBe('off');
    sink.setTones(true);
    sink.play(new Float32Array(10), 48000, 0);
    expect(ctx.started).toHaveLength(1);
  });

  it('resumes a suspended context on enable()', async () => {
    const ctx = mockContext('suspended');
    const sink = new WebAudioSink(() => ctx);
    sink.enable();
    await Promise.resolve();
    expect(ctx.resumes()).toBe(1);
  });

  it('reports unavailable, and stays silent, when no AudioContext can be created', () => {
    const sink = new WebAudioSink(() => { throw new Error('no audio'); });
    sink.enable();
    expect(() => sink.play(new Float32Array(10), 48000, 0)).not.toThrow();
    expect(sink.status).toBe('unavailable');
    const none = new WebAudioSink(() => null);
    none.enable();
    expect(none.status).toBe('unavailable');
  });
});
