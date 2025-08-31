class PitchDetector {
    constructor(sampleRate = 44100) {
        this.sampleRate = sampleRate;
        this.bufferSize = 4096;
        this.processingBuffer = new Float32Array(2048);
        this.minFrequency = 70;   // Hz
        this.maxFrequency = 400;  // Hz
        this.confidenceThreshold = 0.03; // Much lower threshold to catch pluck transients
        this.useHarmonicDetection = true; // Enable harmonic detection for guitar
        
        this.minPeriod = Math.floor(this.sampleRate / this.maxFrequency);
        this.maxPeriod = Math.floor(this.sampleRate / this.minFrequency);
        
    }

    normalizeAudioBuffer(buffer) {
        let max = 0;
        for (let i = 0; i < buffer.length; i++) {
            const abs = Math.abs(buffer[i]);
            if (abs > max) max = abs;
        }
        
        // Check for different signal levels and apply appropriate processing
        if (max > 0.01) {
            // Strong signal - might be clipping, use gentle processing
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

    enhanceGuitarSignal(buffer) {
        // Check for signal polarity inversion first
        let positiveCount = 0;
        let negativeCount = 0;
        for (let i = 0; i < buffer.length; i++) {
            if (buffer[i] > 0.00001) positiveCount++;
            if (buffer[i] < -0.00001) negativeCount++;
        }
        
        if (positiveCount === 0 && negativeCount > buffer.length * 0.1) {
            for (let i = 0; i < buffer.length; i++) {
                buffer[i] = -buffer[i];
            }
        }
        
        // Apply high-pass filter to remove DC offset and very low frequencies
        const alpha = 0.95; // High-pass filter coefficient
        let prev_x = 0, prev_y = 0;
        
        for (let i = 0; i < buffer.length; i++) {
            const x = buffer[i];
            const y = alpha * (prev_y + x - prev_x);
            buffer[i] = y;
            prev_x = x;
            prev_y = y;
        }
        
        // Apply soft compression to boost weak signals while limiting peaks
        for (let i = 0; i < buffer.length; i++) {
            const x = buffer[i];
            const absX = Math.abs(x);
            if (absX > 0) {
                // Soft knee compression - boost weak signals, compress strong ones
                const compressed = Math.sign(x) * Math.pow(absX, 0.7);
                buffer[i] = compressed * 2.0; // Additional gain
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

    autocorrelate(buffer) {
        let maxCorrelation = 0;
        let bestOffset = -1;
        const correlations = [];
        const peakAnalysis = {
            totalPeaks: 0,
            significantPeaks: [],
            bestOffset: -1,
            maxCorrelation: 0,
            confidenceRatio: 0
        };
        
        // Calculate all correlations and find peaks
        for (let offset = this.minPeriod; offset < Math.min(this.maxPeriod, buffer.length / 2); offset++) {
            const correlation = this.autocorrelateAtOffset(buffer, offset);
            correlations.push({ offset, correlation });
            
            if (correlation > maxCorrelation) {
                maxCorrelation = correlation;
                bestOffset = offset;
            }
        }
        
        // Store peak analysis data
        peakAnalysis.bestOffset = bestOffset;
        peakAnalysis.maxCorrelation = maxCorrelation;
        
        // Find all significant peaks (above 60% of max correlation)
        const peakThreshold = maxCorrelation * 0.6;
        for (let i = 1; i < correlations.length - 1; i++) {
            const current = correlations[i];
            const prev = correlations[i - 1];
            const next = correlations[i + 1];
            
            // Check if it's a local peak
            if (current.correlation > prev.correlation && current.correlation > next.correlation && current.correlation > peakThreshold) {
                const frequency = this.sampleRate / current.offset;
                peakAnalysis.significantPeaks.push({
                    offset: current.offset,
                    correlation: current.correlation,
                    frequency: frequency,
                    relativeStrength: current.correlation / maxCorrelation
                });
            }
        }
        
        peakAnalysis.totalPeaks = peakAnalysis.significantPeaks.length;
        peakAnalysis.confidenceRatio = peakAnalysis.significantPeaks.length > 1 
            ? maxCorrelation / peakAnalysis.significantPeaks[1]?.correlation || 1
            : 1;
        
        
        if (bestOffset === -1 || maxCorrelation < this.confidenceThreshold) {
            return {
                frequency: -1,
                confidence: maxCorrelation,
                peakAnalysis: peakAnalysis
            };
        }

        // Simplified: Just use the best correlation result
        let refinedOffset = bestOffset;
        
        // Refine with parabolic interpolation
        if (bestOffset > this.minPeriod && bestOffset < Math.min(this.maxPeriod - 1, buffer.length / 2 - 1)) {
            const y1 = this.autocorrelateAtOffset(buffer, bestOffset - 1);
            const y2 = maxCorrelation;
            const y3 = this.autocorrelateAtOffset(buffer, bestOffset + 1);
            
            const denominator = 2 * (2 * y2 - y1 - y3);
            if (Math.abs(denominator) > 0.001) {
                const x0 = (y3 - y1) / denominator;
                refinedOffset = bestOffset + x0;
            }
        }
        
        const frequency = this.sampleRate / refinedOffset;
        const finalCorrelation = maxCorrelation;
        
        
        // Enhanced Guitar-specific harmonic detection
        let guitarFundamental = frequency;
        let harmonicInfo = { detected: false, harmonic: 1, confidence: 1.0 };
        
        // Check if this frequency could be a harmonic of a guitar string
        const guitarFundamentals = [82.407, 110.000, 146.832, 195.998, 246.942, 329.628]; // Precise standard tuning
        
        const shouldLog = false;
        
        let bestMatch = null;
        let bestMatchError = Infinity;
        
        // First check if it's already close to a fundamental (within 5% to allow for detuning)
        for (let fundamental of guitarFundamentals) {
            const error = Math.abs(frequency - fundamental) / fundamental;
            if (error < 0.05 && error < bestMatchError) {
                bestMatch = { fundamental, harmonic: 1, error, confidence: 1.0 - error };
                bestMatchError = error;
            }
        }
        
        // If not a fundamental, check harmonics (2nd, 3rd, 4th, 5th)
        if (!bestMatch) {
            
            for (let fundamental of guitarFundamentals) {
                for (let harmonic = 2; harmonic <= 5; harmonic++) {
                    const harmonicFreq = fundamental * harmonic;
                    const error = Math.abs(frequency - harmonicFreq) / harmonicFreq;
                    
                    // Be more strict with higher harmonics since they're less reliable
                    const maxError = harmonic === 2 ? 0.03 : (harmonic === 3 ? 0.025 : 0.02);
                    
                    
                    if (error < maxError && error < bestMatchError) {
                        // Confidence decreases with higher harmonics
                        const confidence = (1.0 - error) * (1.0 / harmonic) * 0.8;
                        bestMatch = { fundamental, harmonic, error, confidence };
                        bestMatchError = error;
                    }
                }
            }
        }
        
        // Additional validation: check if the detected fundamental makes sense
        if (bestMatch && this.useHarmonicDetection) {
            // Be much more strict about harmonic corrections - only apply if very confident
            const minConfidence = bestMatch.harmonic === 1 ? 0.95 : (bestMatch.harmonic === 2 ? 0.8 : 0.7);
            
            // For fundamental frequencies (harmonic === 1), prefer the raw detected frequency over "corrected" standard tuning
            if (bestMatch.harmonic === 1) {
                // Don't "correct" to standard tuning - use the actual detected frequency
                guitarFundamental = frequency;
                harmonicInfo = { 
                    detected: false, 
                    harmonic: 1, 
                    confidence: bestMatch.confidence 
                };
            } else if (bestMatch.confidence >= minConfidence) {
                guitarFundamental = bestMatch.fundamental;
                harmonicInfo = { 
                    detected: bestMatch.harmonic > 1, 
                    harmonic: bestMatch.harmonic, 
                    confidence: bestMatch.confidence 
                };
            }
        }
        
        // Store harmonic detection info in peak analysis for debugging
        peakAnalysis.harmonicInfo = harmonicInfo;
        
        return {
            frequency: guitarFundamental,
            confidence: finalCorrelation,
            period: refinedOffset,
            peakAnalysis: peakAnalysis
        };
    }

    detectSilence(buffer, threshold = 0.00000001) { // Even lower threshold to catch pluck transients
        let rms = 0;
        for (let i = 0; i < buffer.length; i++) {
            rms += buffer[i] * buffer[i];
        }
        rms = Math.sqrt(rms / buffer.length);
        
        
        return rms < threshold;
    }

    detectPitch(audioData) {
        if (!audioData || !audioData.timeData) {
            return {
                frequency: -1,
                confidence: 0,
                note: null,
                cents: 0
            };
        }

        const inputBuffer = audioData.timeData;
        
        if (this.detectSilence(inputBuffer)) {
            return {
                frequency: -1,
                confidence: 0,
                note: null,
                cents: 0,
                silent: true
            };
        }

        const processingLength = Math.min(this.processingBuffer.length, inputBuffer.length);
        
        for (let i = 0; i < processingLength; i++) {
            this.processingBuffer[i] = inputBuffer[i];
        }
        
        this.normalizeAudioBuffer(this.processingBuffer);
        
        // Additional signal enhancement for weak guitar signals
        this.enhanceGuitarSignal(this.processingBuffer);
        
        this.applyHannWindow(this.processingBuffer);
        
        const result = this.autocorrelate(this.processingBuffer);
        
        if (result.frequency > 0 && result.confidence > this.confidenceThreshold) {
            const noteInfo = this.frequencyToNote(result.frequency);
            return {
                frequency: result.frequency,
                confidence: result.confidence,
                note: noteInfo.note,
                octave: noteInfo.octave,
                cents: noteInfo.cents,
                targetFrequency: noteInfo.targetFrequency,
                period: result.period,
                peakAnalysis: result.peakAnalysis
            };
        }

        return {
            frequency: -1,
            confidence: result.confidence,
            note: null,
            cents: 0,
            peakAnalysis: result.peakAnalysis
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
}