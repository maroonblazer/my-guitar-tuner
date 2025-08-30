class PerformanceProfiler {
    constructor() {
        this.metrics = {
            audioProcessing: { samples: [], avg: 0, min: Infinity, max: 0 },
            pitchDetection: { samples: [], avg: 0, min: Infinity, max: 0 },
            autocorrelation: { samples: [], avg: 0, min: Infinity, max: 0 },
            displayUpdate: { samples: [], avg: 0, min: Infinity, max: 0 },
            totalLatency: { samples: [], avg: 0, min: Infinity, max: 0 },
            frameRate: { samples: [], avg: 0, currentFPS: 0 }
        };
        
        this.maxSamples = 100; // Keep last 100 samples
        this.timers = new Map(); // Active timers
        this.enabled = true;
        
        // Frame rate tracking
        this.frameCount = 0;
        this.lastFrameTime = performance.now();
        this.frameTimes = [];
        
        // Latency measurement
        this.audioInputTime = 0;
        this.processStartTime = 0;
        
        console.log('Performance profiler initialized');
    }

    startTimer(name) {
        if (!this.enabled) return;
        this.timers.set(name, performance.now());
    }

    endTimer(name) {
        if (!this.enabled || !this.timers.has(name)) return;
        
        const startTime = this.timers.get(name);
        const duration = performance.now() - startTime;
        this.timers.delete(name);
        
        this.addMetric(name, duration);
        return duration;
    }

    addMetric(metricName, value) {
        if (!this.enabled || !this.metrics[metricName]) return;
        
        const metric = this.metrics[metricName];
        
        // Add sample
        metric.samples.push(value);
        if (metric.samples.length > this.maxSamples) {
            metric.samples.shift();
        }
        
        // Update statistics
        metric.avg = metric.samples.reduce((a, b) => a + b, 0) / metric.samples.length;
        metric.min = Math.min(metric.min, value);
        metric.max = Math.max(metric.max, value);
    }

    measureAudioLatency() {
        this.audioInputTime = performance.now();
    }

    measureProcessingStart() {
        this.processStartTime = performance.now();
    }

    measureTotalLatency() {
        if (this.audioInputTime > 0) {
            const totalLatency = performance.now() - this.audioInputTime;
            this.addMetric('totalLatency', totalLatency);
            this.audioInputTime = 0; // Reset for next cycle
        }
    }

    updateFrameRate() {
        const now = performance.now();
        const deltaTime = now - this.lastFrameTime;
        
        this.frameTimes.push(deltaTime);
        if (this.frameTimes.length > 60) { // Keep last 60 frames
            this.frameTimes.shift();
        }
        
        // Calculate FPS
        if (this.frameTimes.length > 0) {
            const avgFrameTime = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
            this.metrics.frameRate.currentFPS = 1000 / avgFrameTime;
            this.addMetric('frameRate', this.metrics.frameRate.currentFPS);
        }
        
        this.lastFrameTime = now;
        this.frameCount++;
    }

    profileAudioProcessing(audioInputInstance, pitchDetectorInstance) {
        if (!this.enabled || !audioInputInstance) return;

        // Override getAudioData to measure timing
        const originalGetAudioData = audioInputInstance.getAudioData.bind(audioInputInstance);
        audioInputInstance.getAudioData = () => {
            this.measureAudioLatency();
            this.startTimer('audioProcessing');
            const result = originalGetAudioData();
            this.endTimer('audioProcessing');
            return result;
        };

        if (pitchDetectorInstance) {
            // Override detectPitch to measure timing
            const originalDetectPitch = pitchDetectorInstance.detectPitch.bind(pitchDetectorInstance);
            pitchDetectorInstance.detectPitch = (audioData) => {
                this.measureProcessingStart();
                this.startTimer('pitchDetection');
                
                // Also measure autocorrelation specifically
                const originalAutocorrelate = pitchDetectorInstance.autocorrelate;
                pitchDetectorInstance.autocorrelate = (buffer) => {
                    this.startTimer('autocorrelation');
                    const result = originalAutocorrelate.call(pitchDetectorInstance, buffer);
                    this.endTimer('autocorrelation');
                    return result;
                };
                
                const result = originalDetectPitch(audioData);
                this.endTimer('pitchDetection');
                this.measureTotalLatency();
                
                // Restore original method
                pitchDetectorInstance.autocorrelate = originalAutocorrelate;
                
                return result;
            };
        }
    }

    profileDisplayUpdate(tunerDisplayInstance) {
        if (!this.enabled || !tunerDisplayInstance) return;

        // Override update method to measure timing
        const originalUpdate = tunerDisplayInstance.update.bind(tunerDisplayInstance);
        tunerDisplayInstance.update = (pitchData) => {
            this.startTimer('displayUpdate');
            const result = originalUpdate(pitchData);
            this.endTimer('displayUpdate');
            this.updateFrameRate();
            return result;
        };
    }

    getStats() {
        const stats = {};
        
        for (const [name, metric] of Object.entries(this.metrics)) {
            if (metric.samples.length > 0) {
                stats[name] = {
                    current: metric.samples[metric.samples.length - 1],
                    average: metric.avg,
                    min: metric.min,
                    max: metric.max,
                    sampleCount: metric.samples.length
                };

                if (name === 'frameRate') {
                    stats[name].current = metric.currentFPS;
                }
            } else {
                stats[name] = { current: 0, average: 0, min: 0, max: 0, sampleCount: 0 };
            }
        }
        
        return stats;
    }

    logStats(detailed = false) {
        const stats = this.getStats();
        
        console.log('📊 Performance Statistics:');
        console.log(`   Audio Processing: ${stats.audioProcessing.average.toFixed(2)}ms avg (${stats.audioProcessing.min.toFixed(2)}-${stats.audioProcessing.max.toFixed(2)}ms)`);
        console.log(`   Pitch Detection: ${stats.pitchDetection.average.toFixed(2)}ms avg (${stats.pitchDetection.min.toFixed(2)}-${stats.pitchDetection.max.toFixed(2)}ms)`);
        console.log(`   Autocorrelation: ${stats.autocorrelation.average.toFixed(2)}ms avg (${stats.autocorrelation.min.toFixed(2)}-${stats.autocorrelation.max.toFixed(2)}ms)`);
        console.log(`   Display Update: ${stats.displayUpdate.average.toFixed(2)}ms avg (${stats.displayUpdate.min.toFixed(2)}-${stats.displayUpdate.max.toFixed(2)}ms)`);
        console.log(`   Total Latency: ${stats.totalLatency.average.toFixed(2)}ms avg (${stats.totalLatency.min.toFixed(2)}-${stats.totalLatency.max.toFixed(2)}ms)`);
        console.log(`   Frame Rate: ${stats.frameRate.currentFPS.toFixed(1)} fps (avg: ${stats.frameRate.average.toFixed(1)})`);

        if (detailed) {
            console.log('\n📈 Detailed Metrics:');
            for (const [name, stat] of Object.entries(stats)) {
                console.log(`   ${name}: ${stat.sampleCount} samples`);
            }
        }

        // Performance warnings
        if (stats.totalLatency.average > 100) {
            console.warn('⚠️ High latency detected:', stats.totalLatency.average.toFixed(2) + 'ms');
        }
        if (stats.frameRate.currentFPS < 30) {
            console.warn('⚠️ Low frame rate detected:', stats.frameRate.currentFPS.toFixed(1) + ' fps');
        }
        if (stats.pitchDetection.max > 20) {
            console.warn('⚠️ Slow pitch detection spikes:', stats.pitchDetection.max.toFixed(2) + 'ms');
        }
    }

    analyzePerformance() {
        const stats = this.getStats();
        const analysis = {
            overall: 'good',
            issues: [],
            recommendations: []
        };

        // Check total latency
        if (stats.totalLatency.average > 150) {
            analysis.overall = 'poor';
            analysis.issues.push('High total latency');
            analysis.recommendations.push('Consider reducing buffer size or processing complexity');
        } else if (stats.totalLatency.average > 100) {
            analysis.overall = 'fair';
            analysis.issues.push('Moderate latency');
        }

        // Check pitch detection performance
        if (stats.pitchDetection.average > 10) {
            analysis.issues.push('Slow pitch detection');
            analysis.recommendations.push('Optimize autocorrelation algorithm');
        }

        // Check frame rate
        if (stats.frameRate.currentFPS < 30) {
            analysis.issues.push('Low frame rate');
            analysis.recommendations.push('Optimize display rendering');
        }

        // Check for performance spikes
        if (stats.pitchDetection.max > stats.pitchDetection.average * 3) {
            analysis.issues.push('Pitch detection performance spikes');
            analysis.recommendations.push('Consider using Web Workers for pitch detection');
        }

        return analysis;
    }

    reset() {
        for (const metric of Object.values(this.metrics)) {
            metric.samples = [];
            metric.avg = 0;
            metric.min = Infinity;
            metric.max = 0;
        }
        this.timers.clear();
        this.frameCount = 0;
        this.frameTimes = [];
        console.log('Performance profiler reset');
    }

    enable() {
        this.enabled = true;
        console.log('Performance profiling enabled');
    }

    disable() {
        this.enabled = false;
        console.log('Performance profiling disabled');
    }

    // Export performance data
    exportData() {
        const data = {
            timestamp: new Date().toISOString(),
            metrics: {},
            analysis: this.analyzePerformance()
        };

        for (const [name, metric] of Object.entries(this.metrics)) {
            data.metrics[name] = {
                samples: [...metric.samples],
                stats: {
                    average: metric.avg,
                    min: metric.min,
                    max: metric.max,
                    count: metric.samples.length
                }
            };
        }

        const dataStr = JSON.stringify(data, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = `tuner-performance-${Date.now()}.json`;
        link.click();
        
        console.log('Performance data exported');
        return data;
    }

    // Start continuous monitoring
    startMonitoring(intervalMs = 10000) {
        this.monitoringInterval = setInterval(() => {
            this.logStats();
        }, intervalMs);
        
        console.log(`Performance monitoring started (${intervalMs}ms intervals)`);
    }

    stopMonitoring() {
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = null;
            console.log('Performance monitoring stopped');
        }
    }
}