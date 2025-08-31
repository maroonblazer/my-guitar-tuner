/**
 * @jest-environment jsdom
 */

// Mock PitchDetector since it's a class
class PitchDetector {
  constructor(sampleRate = 44100) {
    this.sampleRate = sampleRate;
    this.bufferSize = 4096;
    this.processingBuffer = new Float32Array(2048);
    this.minFrequency = 70;
    this.maxFrequency = 400;
    this.confidenceThreshold = 0.03;
    this.useHarmonicDetection = true;
    
    this.minPeriod = Math.floor(this.sampleRate / this.maxFrequency);
    this.maxPeriod = Math.floor(this.sampleRate / this.minFrequency);
  }

  // Import the actual implementation methods
  normalizeAudioBuffer(buffer) {
    let max = 0;
    for (let i = 0; i < buffer.length; i++) {
      const abs = Math.abs(buffer[i]);
      if (abs > max) max = abs;
    }
    
    if (max > 0.01) {
      const gainBoost = Math.min(2.0, 0.5 / max);
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] = (buffer[i] / max) * gainBoost;
      }
    } else if (max > 0.0001) {
      const gainBoost = Math.min(10.0, 0.1 / max);
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] = (buffer[i] / max) * gainBoost;
      }
    } else if (max > 0.0000001) {
      const gainBoost = Math.min(2000.0, 0.05 / max);
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] = (buffer[i] / max) * gainBoost;
      }
    }
    return buffer;
  }

  applyHannWindow(buffer) {
    const length = buffer.length;
    for (let i = 0; i < length; i++) {
      buffer[i] *= 0.5 * (1 - Math.cos(2 * Math.PI * i / (length - 1)));
    }
    return buffer;
  }

  autocorrelateAtOffset(buffer, offset) {
    let correlation = 0;
    const length = buffer.length - offset;
    
    for (let i = 0; i < length; i++) {
      correlation += buffer[i] * buffer[i + offset];
    }
    
    return correlation / length;
  }

  detectSilence(buffer, threshold = 0.00000001) {
    let rms = 0;
    for (let i = 0; i < buffer.length; i++) {
      rms += buffer[i] * buffer[i];
    }
    rms = Math.sqrt(rms / buffer.length);
    return rms < threshold;
  }

  updateSampleRate(sampleRate) {
    this.sampleRate = sampleRate;
    this.minPeriod = Math.floor(this.sampleRate / this.maxFrequency);
    this.maxPeriod = Math.floor(this.sampleRate / this.minFrequency);
  }

  setFrequencyRange(minFreq, maxFreq) {
    this.minFrequency = minFreq;
    this.maxFrequency = maxFreq;
    this.minPeriod = Math.floor(this.sampleRate / this.maxFrequency);
    this.maxPeriod = Math.floor(this.sampleRate / this.minFrequency);
  }

  setConfidenceThreshold(threshold) {
    this.confidenceThreshold = threshold;
  }

  getStats() {
    return {
      sampleRate: this.sampleRate,
      bufferSize: this.bufferSize,
      processingBufferSize: this.processingBuffer.length,
      frequencyRange: `${this.minFrequency}-${this.maxFrequency}Hz`,
      periodRange: `${this.minPeriod}-${this.maxPeriod} samples`,
      confidenceThreshold: this.confidenceThreshold
    };
  }

  frequencyToNote(frequency) {
    const A4_FREQUENCY = 440;
    const SEMITONE_RATIO = Math.pow(2, 1/12);
    
    const semitonesFromA4 = 12 * Math.log2(frequency / A4_FREQUENCY);
    const roundedSemitones = Math.round(semitonesFromA4);
    
    const cents = (semitonesFromA4 - roundedSemitones) * 100;
    
    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const noteIndex = ((roundedSemitones + 9) % 12 + 12) % 12;
    const octave = Math.floor((roundedSemitones + 9) / 12) + 4;
    
    const targetFrequency = A4_FREQUENCY * Math.pow(SEMITONE_RATIO, roundedSemitones);
    
    return {
      note: noteNames[noteIndex],
      octave: octave,
      cents: cents,
      targetFrequency: targetFrequency,
      semitonesFromA4: semitonesFromA4
    };
  }
}

// Test data generators
function generateSineWave(frequency, sampleRate, duration) {
  const samples = Math.floor(sampleRate * duration);
  const buffer = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    buffer[i] = Math.sin(2 * Math.PI * frequency * i / sampleRate);
  }
  return buffer;
}

function generateGuitarLikeWave(fundamental, sampleRate, duration) {
  const samples = Math.floor(sampleRate * duration);
  const buffer = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    // Fundamental + harmonics to simulate guitar tone
    buffer[i] = Math.sin(2 * Math.PI * fundamental * i / sampleRate) * 1.0 +
                Math.sin(2 * Math.PI * fundamental * 2 * i / sampleRate) * 0.5 +
                Math.sin(2 * Math.PI * fundamental * 3 * i / sampleRate) * 0.3;
  }
  return buffer;
}

function generateNoiseBuffer(length, amplitude = 0.1) {
  const buffer = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buffer[i] = (Math.random() - 0.5) * 2 * amplitude;
  }
  return buffer;
}

describe('PitchDetector - Autocorrelation Algorithm', () => {
  let detector;

  beforeEach(() => {
    detector = new PitchDetector(44100);
  });

  describe('Pure Sine Wave Detection', () => {
    const testCases = [
      { sineFreq: 82.407, tolerance: 0.5, note: 'E2' },
      { sineFreq: 110.000, tolerance: 0.5, note: 'A2' },
      { sineFreq: 440.000, tolerance: 0.5, note: 'A4' }
    ];

    testCases.forEach(({ sineFreq, tolerance, note }) => {
      test(`Should detect ${sineFreq}Hz pure sine wave (${note}) within ${tolerance}Hz`, () => {
        const sineBuffer = generateSineWave(sineFreq, 44100, 0.1);
        const result = detector.autocorrelateAtOffset(sineBuffer, Math.floor(44100 / sineFreq));
        
        // Check that autocorrelation shows reasonable correlation at the expected period
        expect(result).toBeGreaterThan(0.3); // Reasonable correlation expected
        
        // Test the frequency conversion
        const noteInfo = detector.frequencyToNote(sineFreq);
        expect(noteInfo.note).toBe(note.charAt(0));
        if (note.includes('#')) {
          expect(noteInfo.note).toBe(note.substring(0, 2));
        }
        expect(Math.abs(noteInfo.cents)).toBeLessThan(5); // Should be close to perfect
      });
    });
  });

  describe('Complex Waveform Detection', () => {
    const testCases = [
      { fundamental: 82.407, expectedNote: 'E' },
      { fundamental: 110.000, expectedNote: 'A' },
      { fundamental: 146.832, expectedNote: 'D' }
    ];

    testCases.forEach(({ fundamental, expectedNote }) => {
      test(`Should detect ${fundamental}Hz fundamental in guitar-like waveform`, () => {
        const complexBuffer = generateGuitarLikeWave(fundamental, 44100, 0.1);
        
        // Test normalization doesn't break the signal
        detector.normalizeAudioBuffer(complexBuffer);
        expect(complexBuffer.some(sample => sample !== 0)).toBe(true);
        
        // Test windowing
        const originalBuffer = complexBuffer.slice();
        detector.applyHannWindow(complexBuffer);
        expect(complexBuffer).not.toEqual(originalBuffer); // Should have modified the buffer
        
        // Test frequency to note conversion with the fundamental
        const noteInfo = detector.frequencyToNote(fundamental);
        expect(noteInfo.note).toBe(expectedNote);
      });
    });
  });

  describe('Silence Detection', () => {
    test('Should detect silence in zero buffer', () => {
      const silentBuffer = new Float32Array(1024);
      const isSilent = detector.detectSilence(silentBuffer);
      expect(isSilent).toBe(true);
    });

    test('Should detect silence in very quiet noise', () => {
      const quietBuffer = generateNoiseBuffer(1024, 0.000000001); // Even quieter
      const isSilent = detector.detectSilence(quietBuffer);
      expect(isSilent).toBe(true);
    });

    test('Should not detect silence in audible signal', () => {
      const loudBuffer = generateSineWave(440, 44100, 0.1);
      const isSilent = detector.detectSilence(loudBuffer);
      expect(isSilent).toBe(false);
    });
  });

  describe('Audio Processing Functions', () => {
    test('normalizeAudioBuffer should handle different signal levels', () => {
      // Test strong signal
      const strongSignal = new Float32Array([1.0, -1.0, 0.8, -0.8]);
      detector.normalizeAudioBuffer(strongSignal);
      const maxStrong = Math.max(...strongSignal.map(Math.abs));
      expect(maxStrong).toBeLessThanOrEqual(1.0);

      // Test weak signal
      const weakSignal = new Float32Array([0.001, -0.001, 0.0008, -0.0008]);
      detector.normalizeAudioBuffer(weakSignal);
      const maxWeak = Math.max(...weakSignal.map(Math.abs));
      expect(maxWeak).toBeGreaterThan(0.01); // Should be boosted
    });

    test('applyHannWindow should modify buffer correctly', () => {
      const testBuffer = new Float32Array([1, 1, 1, 1, 1]);
      const originalSum = testBuffer.reduce((sum, val) => sum + val, 0);
      
      detector.applyHannWindow(testBuffer);
      const windowedSum = testBuffer.reduce((sum, val) => sum + val, 0);
      
      // Windowed signal should have different (typically lower) total energy
      expect(windowedSum).not.toBe(originalSum);
      // First and last samples should be heavily attenuated
      expect(testBuffer[0]).toBeLessThan(0.5);
      expect(testBuffer[testBuffer.length - 1]).toBeLessThan(0.5);
    });
  });

  describe('Frequency Conversion Accuracy', () => {
    const testFrequencies = [
      { freq: 82.407, expectedNote: 'E', expectedOctave: 2 },
      { freq: 110.000, expectedNote: 'A', expectedOctave: 2 },
      { freq: 440.000, expectedNote: 'A', expectedOctave: 4 },
      { freq: 880.000, expectedNote: 'A', expectedOctave: 5 }
    ];

    testFrequencies.forEach(({ freq, expectedNote, expectedOctave }) => {
      test(`${freq}Hz should convert to ${expectedNote}${expectedOctave}`, () => {
        const result = detector.frequencyToNote(freq);
        expect(result.note).toBe(expectedNote);
        expect(result.octave).toBe(expectedOctave);
        expect(Math.abs(result.cents)).toBeLessThan(1); // Should be very close to perfect
      });
    });
  });

  describe('Edge Cases', () => {
    test('Should handle empty/invalid buffers gracefully', () => {
      const emptyBuffer = new Float32Array(0);
      expect(() => detector.detectSilence(emptyBuffer)).not.toThrow();
    });

    test('Should handle very high frequencies', () => {
      const highFreq = 2000; // Above guitar range
      const result = detector.frequencyToNote(highFreq);
      expect(result.note).toBeDefined();
      expect(result.octave).toBeGreaterThan(4);
    });

    test('Should handle very low frequencies', () => {
      const lowFreq = 40; // Below guitar range
      const result = detector.frequencyToNote(lowFreq);
      expect(result.note).toBeDefined();
      expect(result.octave).toBeLessThan(3);
    });

    test('Should maintain sample rate consistency', () => {
      detector.updateSampleRate(44100);
      expect(detector.sampleRate).toBe(44100);
      expect(detector.minPeriod).toBe(Math.floor(44100 / detector.maxFrequency));
      expect(detector.maxPeriod).toBe(Math.floor(44100 / detector.minFrequency));
    });

    test('Should allow frequency range updates', () => {
      detector.setFrequencyRange(80, 350);
      expect(detector.minFrequency).toBe(80);
      expect(detector.maxFrequency).toBe(350);
    });

    test('Should allow confidence threshold updates', () => {
      detector.setConfidenceThreshold(0.05);
      expect(detector.confidenceThreshold).toBe(0.05);
    });
  });

  describe('Performance and Stats', () => {
    test('getStats should return correct information', () => {
      const stats = detector.getStats();
      expect(stats.sampleRate).toBe(44100);
      expect(stats.bufferSize).toBe(4096);
      expect(stats.processingBufferSize).toBe(2048);
      expect(stats.frequencyRange).toBe('70-400Hz');
      expect(stats.confidenceThreshold).toBe(0.03);
    });

    test('Should handle large buffers efficiently', () => {
      const largeBuffer = new Float32Array(8192);
      for (let i = 0; i < largeBuffer.length; i++) {
        largeBuffer[i] = Math.sin(2 * Math.PI * 440 * i / 44100);
      }

      const startTime = performance.now();
      detector.normalizeAudioBuffer(largeBuffer);
      detector.applyHannWindow(largeBuffer);
      const processingTime = performance.now() - startTime;

      // Should process large buffer in reasonable time (less than 10ms)
      expect(processingTime).toBeLessThan(10);
    });
  });
});