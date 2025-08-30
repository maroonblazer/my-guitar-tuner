class PitchDetector {
    constructor(sampleRate = 48000) {
        this.sampleRate = sampleRate;
        this.bufferSize = 4096;
        this.processingBuffer = new Float32Array(2048);
        this.minFrequency = 70;   // Hz
        this.maxFrequency = 400;  // Hz
        this.confidenceThreshold = 0.03; // Much lower threshold to catch pluck transients
        this.useHarmonicDetection = true; // Enable harmonic detection for guitar
        
        this.minPeriod = Math.floor(this.sampleRate / this.maxFrequency);
        this.maxPeriod = Math.floor(this.sampleRate / this.minFrequency);
        
        console.log(`Pitch detector initialized: ${this.minFrequency}-${this.maxFrequency}Hz range`);
        console.log(`Period range: ${this.minPeriod}-${this.maxPeriod} samples`);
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
            console.log(`🔊 Strong signal: max=${max.toFixed(6)}, gentle gain=${gainBoost.toFixed(1)}x`);
        } else if (max > 0.0001) {
            // Medium signal - normal processing
            const gainBoost = Math.min(10.0, 0.1 / max);
            for (let i = 0; i < buffer.length; i++) {
                buffer[i] = (buffer[i] / max) * gainBoost;
            }
            console.log(`🔊 Medium signal: max=${max.toFixed(6)}, normal gain=${gainBoost.toFixed(1)}x`);
        } else if (max > 0.0000001) {
            // Weak signal - aggressive boost
            const gainBoost = Math.min(2000.0, 0.05 / max);
            for (let i = 0; i < buffer.length; i++) {
                buffer[i] = (buffer[i] / max) * gainBoost;
            }
            if (Math.random() < 0.1) {
                console.log(`🔊 Weak signal: max=${max.toFixed(8)}, aggressive gain=${gainBoost.toFixed(1)}x`);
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
        
        // Fix inverted signals (Spark 2 might have inverted polarity)
        if (positiveCount === 0 && negativeCount > buffer.length * 0.1) {
            console.log('🔧 Spark 2 signal inverted - fixing polarity');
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
        
        // Log detailed peak analysis occasionally
        if (Math.random() < 0.1 && peakAnalysis.significantPeaks.length > 0) {
            console.log('🎯 Autocorrelation Peak Analysis:');
            console.log(`   Best correlation: ${maxCorrelation.toFixed(4)} at offset ${bestOffset} (${(this.sampleRate / bestOffset).toFixed(1)}Hz)`);
            console.log(`   Total significant peaks: ${peakAnalysis.totalPeaks}`);
            console.log(`   Confidence ratio: ${peakAnalysis.confidenceRatio.toFixed(2)}`);
            
            peakAnalysis.significantPeaks.slice(0, 3).forEach((peak, index) => {
                console.log(`   Peak ${index + 1}: ${peak.frequency.toFixed(1)}Hz (${(peak.relativeStrength * 100).toFixed(1)}% strength)`);
            });
        }
        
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
        
        // Debug: log what we found
        if (Math.random() < 0.1) {
            const originalFreq = this.sampleRate / bestOffset;
            console.log(`🔍 Autocorr: orig=${originalFreq.toFixed(1)}Hz, fund=${frequency.toFixed(1)}Hz, conf=${finalCorrelation.toFixed(3)}`);
        }
        
        // Enhanced Guitar-specific harmonic detection
        let guitarFundamental = frequency;
        let harmonicInfo = { detected: false, harmonic: 1, confidence: 1.0 };
        
        // Check if this frequency could be a harmonic of a guitar string
        const guitarFundamentals = [82.407, 110.000, 146.832, 195.998, 246.942, 329.628]; // Precise standard tuning
        
        // Only do detailed logging occasionally to reduce noise
        const shouldLog = Math.random() < 0.05;
        if (shouldLog) {
            console.log(`🔍 Checking ${frequency.toFixed(1)}Hz against guitar fundamentals:`);
        }
        
        let bestMatch = null;
        let bestMatchError = Infinity;
        
        // First check if it's already close to a fundamental (within 2%)
        for (let fundamental of guitarFundamentals) {
            const error = Math.abs(frequency - fundamental) / fundamental;
            if (shouldLog) {
                console.log(`  ${fundamental.toFixed(1)}Hz: error=${(error*100).toFixed(1)}% (${error < 0.02 ? 'MATCH' : 'no match'})`);
            }
            if (error < 0.02 && error < bestMatchError) {
                bestMatch = { fundamental, harmonic: 1, error, confidence: 1.0 - error };
                bestMatchError = error;
            }
        }
        
        // If not a fundamental, check harmonics (2nd, 3rd, 4th, 5th)
        if (!bestMatch) {
            if (shouldLog) console.log(`  Checking harmonics:`);
            
            for (let fundamental of guitarFundamentals) {
                for (let harmonic = 2; harmonic <= 5; harmonic++) {
                    const harmonicFreq = fundamental * harmonic;
                    const error = Math.abs(frequency - harmonicFreq) / harmonicFreq;
                    
                    // Be more strict with higher harmonics since they're less reliable
                    const maxError = harmonic === 2 ? 0.03 : (harmonic === 3 ? 0.025 : 0.02);
                    
                    if (shouldLog) {
                        console.log(`    ${fundamental.toFixed(1)}Hz x${harmonic} = ${harmonicFreq.toFixed(1)}Hz: error=${(error*100).toFixed(1)}% (${error < maxError ? 'MATCH' : 'no match'})`);
                    }
                    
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
            // Only apply harmonic correction if confidence is high enough
            const minConfidence = bestMatch.harmonic === 1 ? 0.9 : (bestMatch.harmonic === 2 ? 0.6 : 0.4);
            
            if (bestMatch.confidence >= minConfidence) {
                if (shouldLog || bestMatch.harmonic > 1) {
                    console.log(`🎸 Harmonic detected: ${frequency.toFixed(1)}Hz → ${bestMatch.fundamental.toFixed(1)}Hz (${bestMatch.harmonic}x, conf: ${bestMatch.confidence.toFixed(2)})`);
                }
                guitarFundamental = bestMatch.fundamental;
                harmonicInfo = { 
                    detected: bestMatch.harmonic > 1, 
                    harmonic: bestMatch.harmonic, 
                    confidence: bestMatch.confidence 
                };
            } else {
                if (shouldLog) {
                    console.log(`🎸 Harmonic match too weak: ${bestMatch.confidence.toFixed(2)} < ${minConfidence}, using original frequency`);
                }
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
        
        // Log audio levels more frequently for debugging - show RMS vs threshold relationship
        if (Math.random() < 0.3) { // 30% chance to log - even more frequent for debugging
            const isSilent = rms < threshold;
            const ratio = rms / threshold;
            console.log(`🔊 Audio: RMS=${rms.toFixed(8)} (${ratio.toFixed(1)}x threshold), silent=${isSilent}`);
            
            // Also log peak level and signal characteristics
            let peak = 0;
            let positiveCount = 0;
            let negativeCount = 0;
            
            for (let i = 0; i < buffer.length; i++) {
                const abs = Math.abs(buffer[i]);
                if (abs > peak) peak = abs;
                
                if (buffer[i] > 0.00001) positiveCount++;
                if (buffer[i] < -0.00001) negativeCount++;
            }
            
            console.log(`📊 Peak level: ${peak.toFixed(8)}`);
            console.log(`📊 Signal balance: +${positiveCount} / -${negativeCount} samples`);
            
            // Check for potential clipping or unusual patterns
            if (peak > 0.9) {
                console.log('⚠️ Potential clipping detected!');
            }
            if (positiveCount === 0 || negativeCount === 0) {
                console.log('⚠️ DC offset or one-sided signal detected!');
                
                // Fix inverted/one-sided signals
                if (positiveCount === 0 && negativeCount > buffer.length * 0.1) {
                    console.log('🔧 Fixing inverted signal by flipping polarity');
                    for (let i = 0; i < buffer.length; i++) {
                        buffer[i] = -buffer[i];
                    }
                }
            }
        }
        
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
            console.log(`🔧 Pitch detector returning: freq=${result.frequency}, conf=${result.confidence}, note=${noteInfo.note}${noteInfo.octave}`);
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
        console.log(`Updated sample rate to ${sampleRate}Hz`);
    }

    setFrequencyRange(minFreq, maxFreq) {
        this.minFrequency = minFreq;
        this.maxFrequency = maxFreq;
        this.minPeriod = Math.floor(this.sampleRate / this.maxFrequency);
        this.maxPeriod = Math.floor(this.sampleRate / this.minFrequency);
        console.log(`Updated frequency range: ${minFreq}-${maxFreq}Hz`);
    }

    setConfidenceThreshold(threshold) {
        this.confidenceThreshold = threshold;
        console.log(`Updated confidence threshold: ${threshold}`);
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