// AudioWorklet processor for pitch detection using autocorrelation
// This mirrors the main-thread PitchDetector but is simplified to run in the audio thread.

class PitchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();

    // Configuration
    this.sampleRate_ = sampleRate;
    this.minFrequency = 70;   // Hz
    this.maxFrequency = 400;  // Hz
    this.confidenceThreshold = 0.02;
    this.windowSize = 2048;   // Processing window
    this.bufferSize = 4096;   // Ring buffer size

    // Ring buffer for accumulating input samples
    this.buffer = new Float32Array(this.bufferSize);
    this.writeIndex = 0;
    this.samplesAccumulated = 0;

    // Harmonic handling
    this.useHarmonicDetection = true;
    this.guitarFundamentals = new Float32Array([
      82.407, 110.000, 146.832, 195.998, 246.942, 329.628
    ]);

    // Precompute period range
    this.updatePeriodRange();

    // Broadcast config to node if needed in future
    this.port.onmessage = (event) => {
      const data = event.data || {};
      if (data.type === 'config') {
        if (typeof data.minFrequency === 'number') this.minFrequency = data.minFrequency;
        if (typeof data.maxFrequency === 'number') this.maxFrequency = data.maxFrequency;
        if (typeof data.confidenceThreshold === 'number') this.confidenceThreshold = data.confidenceThreshold;
        if (typeof data.useHarmonicDetection === 'boolean') this.useHarmonicDetection = data.useHarmonicDetection;
        this.updatePeriodRange();
      }
    };
  }

  updatePeriodRange() {
    this.minPeriod = Math.floor(this.sampleRate_ / this.maxFrequency);
    this.maxPeriod = Math.floor(this.sampleRate_ / this.minFrequency);
  }

  // Simple silence detection by RMS
  isSilent(buffer, threshold = 1e-8) {
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
    const rms = Math.sqrt(sum / buffer.length);
    return rms < threshold;
  }

  // Normalize and enhance guitar signal (DC removal + soft compression)
  enhanceGuitarSignal(buffer) {
    // High-pass (remove DC/low freq)
    const alpha = 0.95;
    let prev_x = 0, prev_y = 0;
    for (let i = 0; i < buffer.length; i++) {
      const x = buffer[i];
      const y = alpha * (prev_y + x - prev_x);
      buffer[i] = y;
      prev_x = x;
      prev_y = y;
    }

    // Normalize and soft compress
    let max = 0;
    for (let i = 0; i < buffer.length; i++) {
      const a = Math.abs(buffer[i]);
      if (a > max) max = a;
    }
    const small = 1e-9;
    const gain = max > small ? Math.min(10.0, 0.2 / max) : 10.0;
    for (let i = 0; i < buffer.length; i++) {
      const x = buffer[i] * gain;
      const ax = Math.abs(x);
      buffer[i] = Math.sign(x) * Math.pow(ax, 0.7);
    }
  }

  applyHannWindow(buffer) {
    const len = buffer.length;
    for (let i = 0; i < len; i++) {
      buffer[i] *= 0.5 * (1 - Math.cos(2 * Math.PI * i / (len - 1)));
    }
  }

  autocorrelateAtOffset(buf, offset) {
    let corr = 0;
    const length = buf.length - offset;
    for (let i = 0; i < length; i++) corr += buf[i] * buf[i + offset];
    return corr / length;
  }

  detectPitch(buffer) {
    if (this.isSilent(buffer)) {
      return { frequency: -1, confidence: 0 };
    }

    // Copy latest window and pre-process
    const windowed = buffer.slice(0);
    this.enhanceGuitarSignal(windowed);
    this.applyHannWindow(windowed);

    let maxCorrelation = 0;
    let bestOffset = -1;
    const upper = Math.min(this.maxPeriod, Math.floor(windowed.length / 2));
    for (let offset = this.minPeriod; offset < upper; offset++) {
      const c = this.autocorrelateAtOffset(windowed, offset);
      if (c > maxCorrelation) {
        maxCorrelation = c;
        bestOffset = offset;
      }
    }

    if (bestOffset === -1 || maxCorrelation < this.confidenceThreshold) {
      return { frequency: -1, confidence: maxCorrelation };
    }

    // Parabolic interpolation for refinement
    let refined = bestOffset;
    if (bestOffset > this.minPeriod + 1 && bestOffset + 1 < upper) {
      const y1 = this.autocorrelateAtOffset(windowed, bestOffset - 1);
      const y2 = maxCorrelation;
      const y3 = this.autocorrelateAtOffset(windowed, bestOffset + 1);
      const denom = 2 * (2 * y2 - y1 - y3);
      if (Math.abs(denom) > 1e-3) {
        const x0 = (y3 - y1) / denom;
        refined = bestOffset + x0;
      }
    }

    const rawFrequency = this.sampleRate_ / refined;
    return { frequency: rawFrequency, confidence: maxCorrelation, period: refined };
  }

  frequencyToNote(frequency) {
    const A4 = 440;
    const r = Math.pow(2, 1 / 12);
    const semitones = 12 * Math.log2(frequency / A4);
    const rounded = Math.round(semitones);
    const cents = (semitones - rounded) * 100;
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const idx = ((rounded + 9) % 12 + 12) % 12;
    const octave = Math.floor((rounded + 9) / 12) + 4;
    const targetFreq = A4 * Math.pow(r, rounded);
    return { note: names[idx], octave, cents, targetFrequency: targetFreq };
  }

  process(inputs, outputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;

    // Mix down all available channels to mono
    const channelCount = input.length;
    if (channelCount === 0) return true;
    const firstChannel = input[0];
    if (!firstChannel) return true;
    const frameCount = firstChannel.length;

    // Write into ring buffer (mono mix)
    for (let i = 0; i < frameCount; i++) {
      let sample = 0;
      for (let c = 0; c < channelCount; c++) {
        const ch = input[c];
        sample += ch ? ch[i] : 0;
      }
      sample = sample / channelCount;
      this.buffer[this.writeIndex] = sample;
      this.writeIndex = (this.writeIndex + 1) % this.bufferSize;
      if (this.samplesAccumulated < this.bufferSize) this.samplesAccumulated++;
    }

    // When enough samples accumulated, run detection on the latest window
    if (this.samplesAccumulated >= this.windowSize) {
      // Extract contiguous window ending at writeIndex
      const window = new Float32Array(this.windowSize);
      const start = (this.writeIndex - this.windowSize + this.bufferSize) % this.bufferSize;
      if (start + this.windowSize <= this.bufferSize) {
        window.set(this.buffer.subarray(start, start + this.windowSize));
      } else {
        const firstLen = this.bufferSize - start;
        window.set(this.buffer.subarray(start, this.bufferSize), 0);
        window.set(this.buffer.subarray(0, this.windowSize - firstLen), firstLen);
      }

      const result = this.detectPitch(window);
      if (result.frequency > 0) {
        // Optional harmonic correction tuned for guitar
        let fundamental = result.frequency;
        if (this.useHarmonicDetection) {
          let best = null;
          let bestErr = 1e9;
          // If close to a fundamental within 5% keep it
          for (let i = 0; i < this.guitarFundamentals.length; i++) {
            const f0 = this.guitarFundamentals[i];
            const err = Math.abs(result.frequency - f0) / f0;
            if (err < 0.05 && err < bestErr) { bestErr = err; best = { f0, h: 1, conf: 1 - err }; }
          }
          // Otherwise check low harmonics 2..5 with stricter bounds
          if (!best) {
            for (let i = 0; i < this.guitarFundamentals.length; i++) {
              const f0 = this.guitarFundamentals[i];
              for (let h = 2; h <= 5; h++) {
                const fh = f0 * h;
                const err = Math.abs(result.frequency - fh) / fh;
                const maxErr = h === 2 ? 0.03 : (h === 3 ? 0.025 : 0.02);
                if (err < maxErr && err < bestErr) {
                  const conf = (1 - err) * (1 / h) * 0.8;
                  bestErr = err; best = { f0, h, conf };
                }
              }
            }
          }
          if (best) {
            // Only correct when sufficiently confident; keep raw on harmonic=1
            if (best.h === 1) {
              fundamental = result.frequency;
            } else if (best.conf >= (best.h === 2 ? 0.8 : 0.7)) {
              fundamental = best.f0;
            }
          }
        }

        const noteInfo = this.frequencyToNote(fundamental);
        this.port.postMessage({
          frequency: fundamental,
          confidence: result.confidence,
          note: noteInfo.note,
          octave: noteInfo.octave,
          cents: noteInfo.cents,
          targetFrequency: noteInfo.targetFrequency,
          period: result.period
        });
      } else {
        this.port.postMessage({ frequency: -1, confidence: result.confidence });
      }
    }

    // Pass-through silence (no audible output). Return true to keep alive.
    return true;
  }
}

registerProcessor('pitch-processor', PitchProcessor);
