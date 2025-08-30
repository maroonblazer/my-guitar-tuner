class TestToneGenerator {
    constructor() {
        this.audioContext = null;
        this.oscillator = null;
        this.gainNode = null;
        this.isPlaying = false;
        this.currentFrequency = 440;
        this.volume = 0.1;
        
        // Guitar frequencies for testing
        this.testFrequencies = {
            'E2': 82.407,    // Low E string
            'A2': 110.000,   // A string  
            'D3': 146.832,   // D string
            'G3': 195.998,   // G string
            'B3': 246.942,   // B string
            'E4': 329.628,   // High E string
            'A4': 440.000,   // A440 reference
            'Custom': 0      // User-defined frequency
        };
    }

    async initialize() {
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.audioContext = new AudioContext();
            console.log('Test tone generator initialized');
            return true;
        } catch (error) {
            console.error('Failed to initialize test tone generator:', error);
            return false;
        }
    }

    createOscillator() {
        if (!this.audioContext) return null;

        this.oscillator = this.audioContext.createOscillator();
        this.gainNode = this.audioContext.createGain();

        this.oscillator.connect(this.gainNode);
        this.gainNode.connect(this.audioContext.destination);

        this.oscillator.type = 'sine'; // Pure sine wave for accurate testing
        this.oscillator.frequency.setValueAtTime(this.currentFrequency, this.audioContext.currentTime);
        this.gainNode.gain.setValueAtTime(this.volume, this.audioContext.currentTime);

        return this.oscillator;
    }

    playTone(frequency = null, duration = null) {
        if (this.isPlaying) {
            this.stop();
        }

        if (frequency !== null) {
            this.currentFrequency = frequency;
        }

        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }

        const oscillator = this.createOscillator();
        if (!oscillator) return false;

        console.log(`🎵 Playing test tone: ${this.currentFrequency.toFixed(2)}Hz`);
        
        oscillator.start();
        this.isPlaying = true;

        if (duration) {
            setTimeout(() => {
                this.stop();
            }, duration);
        }

        return true;
    }

    stop() {
        if (this.oscillator && this.isPlaying) {
            try {
                this.oscillator.stop();
                this.oscillator.disconnect();
                this.gainNode.disconnect();
            } catch (error) {
                // Oscillator might already be stopped
            }
            
            this.oscillator = null;
            this.gainNode = null;
            this.isPlaying = false;
            console.log('🔇 Test tone stopped');
        }
    }

    setVolume(volume) {
        this.volume = Math.max(0, Math.min(1, volume));
        if (this.gainNode && this.isPlaying) {
            this.gainNode.gain.setValueAtTime(this.volume, this.audioContext.currentTime);
        }
    }

    setWaveform(type) {
        const validTypes = ['sine', 'square', 'sawtooth', 'triangle'];
        if (validTypes.includes(type) && this.oscillator) {
            this.oscillator.type = type;
            console.log(`🎼 Waveform changed to: ${type}`);
        }
    }

    // Play guitar string frequencies for tuning validation
    playGuitarString(stringName) {
        const frequency = this.testFrequencies[stringName];
        if (frequency && frequency > 0) {
            return this.playTone(frequency);
        } else {
            console.error('Invalid guitar string:', stringName);
            return false;
        }
    }

    // Sweep through frequencies for calibration testing
    sweepFrequencies(startFreq, endFreq, duration = 5000, steps = 50) {
        if (this.isPlaying) {
            this.stop();
        }

        const stepSize = (endFreq - startFreq) / steps;
        const stepDuration = duration / steps;
        
        console.log(`🔄 Starting frequency sweep: ${startFreq}Hz → ${endFreq}Hz over ${duration}ms`);
        
        let currentStep = 0;
        const sweepInterval = setInterval(() => {
            if (currentStep >= steps) {
                clearInterval(sweepInterval);
                this.stop();
                console.log('✅ Frequency sweep completed');
                return;
            }

            const frequency = startFreq + (stepSize * currentStep);
            this.playTone(frequency);
            
            currentStep++;
        }, stepDuration);

        return sweepInterval;
    }

    // Generate chord (multiple frequencies) for harmonic testing
    playChord(frequencies, duration = null) {
        if (this.isPlaying) {
            this.stop();
        }

        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }

        const oscillators = [];
        const gainNodes = [];

        frequencies.forEach((freq, index) => {
            const osc = this.audioContext.createOscillator();
            const gain = this.audioContext.createGain();

            osc.connect(gain);
            gain.connect(this.audioContext.destination);

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, this.audioContext.currentTime);
            gain.gain.setValueAtTime(this.volume / frequencies.length, this.audioContext.currentTime); // Distribute volume

            osc.start();
            oscillators.push(osc);
            gainNodes.push(gain);
        });

        console.log(`🎼 Playing chord: ${frequencies.map(f => f.toFixed(1)).join(', ')}Hz`);
        this.isPlaying = true;

        // Store references for cleanup
        this.oscillators = oscillators;
        this.gainNodes = gainNodes;

        if (duration) {
            setTimeout(() => {
                this.stopChord();
            }, duration);
        }

        return true;
    }

    stopChord() {
        if (this.oscillators && this.gainNodes) {
            this.oscillators.forEach(osc => {
                try {
                    osc.stop();
                    osc.disconnect();
                } catch (error) {
                    // Already stopped
                }
            });

            this.gainNodes.forEach(gain => gain.disconnect());

            this.oscillators = null;
            this.gainNodes = null;
            this.isPlaying = false;
            console.log('🔇 Chord stopped');
        }
    }

    // Test accuracy by playing known frequencies and measuring detection
    runAccuracyTest() {
        console.log('🧪 Starting pitch detection accuracy test...');
        
        const testSequence = [
            { name: 'E2 (Low E)', freq: 82.407, duration: 3000 },
            { name: 'A2 (A string)', freq: 110.000, duration: 3000 },
            { name: 'D3 (D string)', freq: 146.832, duration: 3000 },
            { name: 'G3 (G string)', freq: 195.998, duration: 3000 },
            { name: 'B3 (B string)', freq: 246.942, duration: 3000 },
            { name: 'E4 (High E)', freq: 329.628, duration: 3000 },
            { name: 'A4 (Reference)', freq: 440.000, duration: 3000 }
        ];

        let currentTest = 0;
        const runNextTest = () => {
            if (currentTest >= testSequence.length) {
                console.log('✅ Accuracy test completed');
                return;
            }

            const test = testSequence[currentTest];
            console.log(`🎯 Testing: ${test.name} (${test.freq}Hz)`);
            
            this.playTone(test.freq);
            
            setTimeout(() => {
                this.stop();
                setTimeout(() => {
                    currentTest++;
                    runNextTest();
                }, 1000); // 1 second pause between tests
            }, test.duration);
        };

        runNextTest();
    }

    // Create UI controls for the test tone generator
    createControls() {
        const controlsHtml = `
            <div class="test-tone-controls" id="testToneControls" style="display: none;">
                <div class="control-header">
                    <h3>Test Tone Generator</h3>
                    <button id="testToneToggle">Hide</button>
                </div>
                <div class="control-section">
                    <label>Frequency: <input type="number" id="testFreq" value="440" min="50" max="1000" step="0.1"> Hz</label>
                    <button id="playTone">Play</button>
                    <button id="stopTone">Stop</button>
                </div>
                <div class="control-section">
                    <label>Volume: <input type="range" id="testVolume" min="0" max="1" step="0.01" value="0.1"></label>
                    <select id="waveformType">
                        <option value="sine">Sine</option>
                        <option value="square">Square</option>
                        <option value="sawtooth">Sawtooth</option>
                        <option value="triangle">Triangle</option>
                    </select>
                </div>
                <div class="control-section">
                    <h4>Guitar Strings:</h4>
                    <div class="string-buttons">
                        <button class="string-btn" data-string="E2">E2</button>
                        <button class="string-btn" data-string="A2">A2</button>
                        <button class="string-btn" data-string="D3">D3</button>
                        <button class="string-btn" data-string="G3">G3</button>
                        <button class="string-btn" data-string="B3">B3</button>
                        <button class="string-btn" data-string="E4">E4</button>
                    </div>
                </div>
                <div class="control-section">
                    <button id="accuracyTest">Run Accuracy Test</button>
                    <button id="sweepTest">Frequency Sweep</button>
                </div>
            </div>
        `;

        // Add to the page
        const container = document.querySelector('.container');
        if (container) {
            container.insertAdjacentHTML('beforeend', controlsHtml);
            this.setupControlEventListeners();
        }
    }

    setupControlEventListeners() {
        const elements = {
            controls: document.getElementById('testToneControls'),
            toggle: document.getElementById('testToneToggle'),
            freqInput: document.getElementById('testFreq'),
            playBtn: document.getElementById('playTone'),
            stopBtn: document.getElementById('stopTone'),
            volumeSlider: document.getElementById('testVolume'),
            waveformSelect: document.getElementById('waveformType'),
            stringButtons: document.querySelectorAll('.string-btn'),
            accuracyBtn: document.getElementById('accuracyTest'),
            sweepBtn: document.getElementById('sweepTest')
        };

        if (elements.toggle) {
            elements.toggle.addEventListener('click', () => {
                elements.controls.style.display = 'none';
            });
        }

        if (elements.playBtn) {
            elements.playBtn.addEventListener('click', () => {
                const freq = parseFloat(elements.freqInput.value);
                if (freq && freq > 0) {
                    this.playTone(freq);
                }
            });
        }

        if (elements.stopBtn) {
            elements.stopBtn.addEventListener('click', () => {
                this.stop();
            });
        }

        if (elements.volumeSlider) {
            elements.volumeSlider.addEventListener('input', (e) => {
                this.setVolume(parseFloat(e.target.value));
            });
        }

        if (elements.waveformSelect) {
            elements.waveformSelect.addEventListener('change', (e) => {
                this.setWaveform(e.target.value);
            });
        }

        elements.stringButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const stringName = e.target.dataset.string;
                this.playGuitarString(stringName);
            });
        });

        if (elements.accuracyBtn) {
            elements.accuracyBtn.addEventListener('click', () => {
                this.runAccuracyTest();
            });
        }

        if (elements.sweepBtn) {
            elements.sweepBtn.addEventListener('click', () => {
                this.sweepFrequencies(70, 400, 10000); // Guitar range over 10 seconds
            });
        }
    }

    showControls() {
        const controls = document.getElementById('testToneControls');
        if (controls) {
            controls.style.display = 'block';
        }
    }

    hideControls() {
        const controls = document.getElementById('testToneControls');
        if (controls) {
            controls.style.display = 'none';
        }
    }
}