class DebugOverlay {
    constructor() {
        this.isVisible = false;
        this.elements = {};
        this.waveformCanvas = null;
        this.waveformCtx = null;
        
        // Data storage for debugging
        this.lastAudioData = null;
        this.lastPitchData = null;
        this.lastProcessingTime = 0;
        this.lastAutocorrelationData = null;
        
        // Update rate control
        this.lastUpdateTime = 0;
        this.updateInterval = 100; // Update debug info every 100ms
    }

    initialize() {
        this.initializeElements();
        this.setupEventListeners();
        this.initializeWaveformCanvas();
        console.log('Debug overlay initialized');
        return true;
    }

    initializeElements() {
        this.elements = {
            debugButton: document.getElementById('debugButton'),
            debugOverlay: document.getElementById('debugOverlay'),
            debugToggle: document.getElementById('debugToggle'),
            
            // Audio level elements
            debugRMS: document.getElementById('debugRMS'),
            debugPeak: document.getElementById('debugPeak'),
            debugSampleRate: document.getElementById('debugSampleRate'),
            
            // Pitch detection elements
            debugRawFreq: document.getElementById('debugRawFreq'),
            debugConfidence: document.getElementById('debugConfidence'),
            debugPeriod: document.getElementById('debugPeriod'),
            debugProcessingTime: document.getElementById('debugProcessingTime'),
            
            // Autocorrelation elements
            debugBestOffset: document.getElementById('debugBestOffset'),
            debugMaxCorrelation: document.getElementById('debugMaxCorrelation'),
            debugHarmonic: document.getElementById('debugHarmonic')
        };

        // Check for missing elements
        Object.keys(this.elements).forEach(key => {
            if (!this.elements[key]) {
                console.warn(`Debug element not found: ${key}`);
            }
        });
    }

    setupEventListeners() {
        if (this.elements.debugButton) {
            this.elements.debugButton.addEventListener('click', () => {
                this.toggle();
            });
        }

        if (this.elements.debugToggle) {
            this.elements.debugToggle.addEventListener('click', () => {
                this.hide();
            });
        }

        // Keyboard shortcut for debug overlay (Ctrl+D)
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey && e.key === 'd') {
                e.preventDefault();
                this.toggle();
            }
        });
    }

    initializeWaveformCanvas() {
        this.waveformCanvas = document.getElementById('debugWaveform');
        if (this.waveformCanvas) {
            this.waveformCtx = this.waveformCanvas.getContext('2d');
            this.clearWaveform();
        }
    }

    show() {
        if (this.elements.debugOverlay) {
            this.elements.debugOverlay.style.display = 'block';
            this.isVisible = true;
        }
    }

    hide() {
        if (this.elements.debugOverlay) {
            this.elements.debugOverlay.style.display = 'none';
            this.isVisible = false;
        }
    }

    toggle() {
        if (this.isVisible) {
            this.hide();
        } else {
            this.show();
        }
    }

    updateAudioLevels(audioData, sampleRate) {
        if (!audioData || !audioData.timeData) return;

        const now = Date.now();
        if (now - this.lastUpdateTime < this.updateInterval) return;
        this.lastUpdateTime = now;

        const buffer = audioData.timeData;
        
        // Calculate RMS level
        let rmsSum = 0;
        let peak = 0;
        
        for (let i = 0; i < buffer.length; i++) {
            const sample = buffer[i];
            rmsSum += sample * sample;
            const abs = Math.abs(sample);
            if (abs > peak) peak = abs;
        }
        
        const rms = Math.sqrt(rmsSum / buffer.length);
        
        // Update elements
        if (this.elements.debugRMS) {
            this.elements.debugRMS.textContent = rms.toFixed(8);
        }
        if (this.elements.debugPeak) {
            this.elements.debugPeak.textContent = peak.toFixed(8);
        }
        if (this.elements.debugSampleRate) {
            this.elements.debugSampleRate.textContent = sampleRate + ' Hz';
        }

        // Store for waveform display
        this.lastAudioData = audioData;
        
        if (this.isVisible) {
            this.updateWaveform(buffer);
        }
    }

    updatePitchData(pitchData, processingTime, autocorrelationData = null) {
        const now = Date.now();
        if (now - this.lastUpdateTime < this.updateInterval) return;

        this.lastPitchData = pitchData;
        this.lastProcessingTime = processingTime;
        this.lastAutocorrelationData = autocorrelationData;

        if (!this.isVisible) return;

        // Update pitch detection elements
        if (this.elements.debugRawFreq) {
            this.elements.debugRawFreq.textContent = pitchData.frequency > 0 
                ? pitchData.frequency.toFixed(2) 
                : '--';
        }
        
        if (this.elements.debugConfidence) {
            this.elements.debugConfidence.textContent = (pitchData.confidence * 100).toFixed(1) + '%';
        }
        
        if (this.elements.debugPeriod && pitchData.period) {
            this.elements.debugPeriod.textContent = pitchData.period.toFixed(2);
        }
        
        if (this.elements.debugProcessingTime) {
            this.elements.debugProcessingTime.textContent = processingTime.toFixed(2);
        }

        // Update autocorrelation data from pitch data
        if (pitchData.peakAnalysis) {
            const peakData = pitchData.peakAnalysis;
            
            if (this.elements.debugBestOffset) {
                this.elements.debugBestOffset.textContent = peakData.bestOffset || '--';
            }
            if (this.elements.debugMaxCorrelation) {
                this.elements.debugMaxCorrelation.textContent = peakData.maxCorrelation 
                    ? peakData.maxCorrelation.toFixed(4) 
                    : '--';
            }
            if (this.elements.debugHarmonic) {
                let harmonicText = '';
                
                if (peakData.harmonicInfo && peakData.harmonicInfo.detected) {
                    harmonicText = `${peakData.harmonicInfo.harmonic}x harmonic (${(peakData.harmonicInfo.confidence * 100).toFixed(0)}%)`;
                } else if (peakData.harmonicInfo) {
                    harmonicText = `Fundamental (${(peakData.harmonicInfo.confidence * 100).toFixed(0)}%)`;
                } else if (peakData.totalPeaks > 1) {
                    harmonicText = `${peakData.totalPeaks} peaks (ratio: ${peakData.confidenceRatio.toFixed(2)})`;
                } else {
                    harmonicText = 'Single peak';
                }
                
                this.elements.debugHarmonic.textContent = harmonicText;
            }
        }
        
        // Update from legacy autocorrelation data if provided
        if (autocorrelationData) {
            if (this.elements.debugBestOffset && !pitchData.peakAnalysis) {
                this.elements.debugBestOffset.textContent = autocorrelationData.bestOffset || '--';
            }
            if (this.elements.debugMaxCorrelation && !pitchData.peakAnalysis) {
                this.elements.debugMaxCorrelation.textContent = autocorrelationData.maxCorrelation 
                    ? autocorrelationData.maxCorrelation.toFixed(4) 
                    : '--';
            }
        }
    }

    updateWaveform(buffer) {
        if (!this.waveformCtx || !buffer) return;

        const canvas = this.waveformCanvas;
        const ctx = this.waveformCtx;
        const width = canvas.width;
        const height = canvas.height;

        // Clear canvas
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--bg-primary') || '#ffffff';
        ctx.fillRect(0, 0, width, height);

        // Draw waveform
        ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--accent-color') || '#3b82f6';
        ctx.lineWidth = 1;
        ctx.beginPath();

        const step = buffer.length / width;
        const centerY = height / 2;
        const scale = height * 0.4; // Scale factor for waveform

        for (let x = 0; x < width; x++) {
            const index = Math.floor(x * step);
            const sample = buffer[index] || 0;
            const y = centerY + (sample * scale);
            
            if (x === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        
        ctx.stroke();

        // Draw zero line
        ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--border-color') || '#e5e7eb';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, centerY);
        ctx.lineTo(width, centerY);
        ctx.stroke();
    }

    clearWaveform() {
        if (!this.waveformCtx) return;

        const canvas = this.waveformCanvas;
        const ctx = this.waveformCtx;
        
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--bg-primary') || '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw center line
        ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--border-color') || '#e5e7eb';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();
    }

    logAutocorrelationPeaks(correlations, threshold) {
        if (!this.isVisible) return;

        // Find all peaks above threshold
        const peaks = [];
        for (let i = 1; i < correlations.length - 1; i++) {
            const current = correlations[i];
            const prev = correlations[i - 1];
            const next = correlations[i + 1];
            
            if (current.correlation > threshold && current.correlation > prev.correlation && current.correlation > next.correlation) {
                peaks.push({
                    offset: current.offset,
                    correlation: current.correlation,
                    frequency: (this.lastAudioData?.sampleRate || 44100) / current.offset
                });
            }
        }

        // Sort by correlation strength
        peaks.sort((a, b) => b.correlation - a.correlation);

        console.log('🔍 Autocorrelation Peaks:', peaks.slice(0, 5));
        return peaks;
    }

    exportDebugData() {
        const debugData = {
            timestamp: new Date().toISOString(),
            audioData: {
                rms: this.lastAudioData ? Utils.calculateRMS(this.lastAudioData.timeData) : null,
                peak: this.lastAudioData ? Utils.calculatePeakLevel(this.lastAudioData.timeData) : null,
                sampleRate: this.lastAudioData ? this.lastAudioData.sampleRate : null
            },
            pitchData: this.lastPitchData,
            processingTime: this.lastProcessingTime,
            autocorrelationData: this.lastAutocorrelationData
        };

        const dataStr = JSON.stringify(debugData, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = `tuner-debug-${new Date().getTime()}.json`;
        link.click();
        
        console.log('Debug data exported');
    }

    reset() {
        this.lastAudioData = null;
        this.lastPitchData = null;
        this.lastProcessingTime = 0;
        this.lastAutocorrelationData = null;
        
        // Clear all debug displays
        Object.keys(this.elements).forEach(key => {
            if (key.startsWith('debug') && this.elements[key] && this.elements[key].textContent !== undefined) {
                if (key.includes('RMS') || key.includes('Peak')) {
                    this.elements[key].textContent = '0.000000';
                } else {
                    this.elements[key].textContent = '--';
                }
            }
        });

        this.clearWaveform();
    }
}