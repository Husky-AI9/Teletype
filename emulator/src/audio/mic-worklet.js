// AudioWorklet processor for Listen mode: copies each 128-frame block of the
// first input channel to the main thread. It produces silence and keeps nothing.
class MicCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length > 0) {
      const copy = channel.slice(0);
      this.port.postMessage(copy, [copy.buffer]);
    }
    return true;
  }
}

registerProcessor('tt-mic-capture', MicCaptureProcessor);
