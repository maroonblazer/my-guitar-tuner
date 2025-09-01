class GuitarTunerApp {
    constructor() {
        this.audioInput = null;
        this.pitchDetector = null;
        this.tunerDisplay = null;
        this.debugOverlay = null;
        this.performanceProfiler = null;
        this.testToneGenerator = null;
        
        this.isRunning = false;
        this.updateInterval = null;
        this.updateRate = 15; // Hz
        this.useWorklet = false;
        this.latestPitchData = null;
        
        this.currentState = {
            frequency: 0,
            note: null,
            octave: null,
            cents: 0,
            confidence: 0,
            stringIndex: -1,
            targetFrequency: 0,
            isListening: false,
            selectedTuning: 'standard',
            theme: 'light'
        };
        
        this.elements = {};
        this.lastLogTime = 0;
        this.logInterval = 500; // Log every 0.5 seconds for better debugging
        
        // Frequency stabilization - reduced for guitar transients
        this.recentFrequencies = [];
        this.stabilityBuffer = 1; // Single reading for immediate response to plucks
        
        // Enhanced note hold system to prevent rapid switching
        this.currentHeldNote = null;
        this.currentHeldOctave = null;
        this.noteHoldStartTime = 0;
        this.minNoteHoldTime = 400; // Much shorter hold time for better responsiveness 
        this.noteConfirmationCount = 0;
        this.minConfirmationsForChange = 1; // Only need 1 confirmation for faster response
        this.consecutiveNoteReadings = []; // Track recent note readings for stability
        this.maxReadingsBuffer = 3; // Smaller buffer for faster response
        
        // Track user device selection to prevent auto-override
        this.userSelectedDeviceId = null;
    }

    async initialize() {
        try {
            this.initializeElements();
            this.setupEventListeners();
            
            this.audioInput = new AudioInput();
            await this.audioInput.initialize();
            
            this.pitchDetector = new PitchDetector();
            
            this.tunerDisplay = new TunerDisplay();
            this.tunerDisplay.initialize();
            
            this.debugOverlay = new DebugOverlay();
            this.debugOverlay.initialize();
            
            this.performanceProfiler = new PerformanceProfiler();
            this.performanceProfiler.profileAudioProcessing(this.audioInput, this.pitchDetector);
            this.performanceProfiler.profileDisplayUpdate(this.tunerDisplay);
            
            this.testToneGenerator = new TestToneGenerator();
            await this.testToneGenerator.initialize();
            
            this.loadPreferences();
            this.setupTuningSelector();
            this.setupDeviceSelector();
            
            this.updateState({ selectedTuning: Preferences.get('selectedTuning') });
            
            return true;
            
        } catch (error) {
            console.error('Failed to initialize app:', error);
            this.showError('Failed to initialize the tuner: ' + error.message);
            return false;
        }
    }

    initializeElements() {
        this.elements = {
            startButton: document.getElementById('startButton'),
            stopButton: document.getElementById('stopButton'),
            tuningSelect: document.getElementById('tuningSelect'),
            deviceSelect: document.getElementById('deviceSelect'),
            themeToggle: document.getElementById('themeToggle'),
            workletToggle: document.getElementById('workletToggle'),
            currentDevice: document.getElementById('currentDevice'),
            deviceInfo: document.getElementById('deviceInfo')
        };

    }

    setupEventListeners() {
        if (this.elements.startButton) {
            this.elements.startButton.addEventListener('click', () => this.start());
        }
        
        if (this.elements.stopButton) {
            this.elements.stopButton.addEventListener('click', () => this.stop());
        }
        
        if (this.elements.tuningSelect) {
            this.elements.tuningSelect.addEventListener('change', (e) => {
                this.changeTuning(e.target.value);
            });
        }
        
        this.attachDeviceSelectListener();
        
        if (this.elements.themeToggle) {
            this.elements.themeToggle.addEventListener('click', () => {
                this.toggleTheme();
            });
        }

        if (this.elements.workletToggle) {
            this.elements.workletToggle.addEventListener('change', (e) => {
                const enabled = !!e.target.checked;
                Preferences.set('enableWorklet', enabled);
                // Apply change by restarting audio pipeline if running
                if (this.isRunning) {
                    this.stop();
                    setTimeout(() => this.start(), 100);
                }
            });
        }
        
        window.addEventListener('beforeunload', () => this.stop());
        
    }

    loadPreferences() {
        const prefs = Preferences.load();
        this.updateRate = prefs.updateRate || 15;
        this.currentState.theme = prefs.theme;
        this.currentState.selectedTuning = prefs.selectedTuning;
        if (this.elements.workletToggle) {
            this.elements.workletToggle.checked = !!prefs.enableWorklet;
        }
        
        if (this.tunerDisplay) {
            this.tunerDisplay.updateTheme(prefs.theme);
        }
        
        // Apply theme to DOM
        Preferences.applyTheme();
    }

    setupTuningSelector() {
        if (!this.elements.tuningSelect) return;
        
        const tunings = Tunings.getAllTunings();
        this.elements.tuningSelect.innerHTML = '';
        
        Object.keys(tunings).forEach(key => {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = tunings[key].name;
            if (key === this.currentState.selectedTuning) {
                option.selected = true;
            }
            this.elements.tuningSelect.appendChild(option);
        });
    }

    async setupDeviceSelector() {
        if (!this.elements.deviceSelect || !this.audioInput) return;
        
        
        const devices = await this.audioInput.enumerateDevices();
        this.elements.deviceSelect.innerHTML = '<option value="">Select Audio Device</option>';
        
        devices.forEach((device, index) => {
            const option = document.createElement('option');
            option.value = device.deviceId;
            
            let displayName = device.label || `Device ${index + 1}`;
            
            // Highlight guitar-related devices
            if (device.label && (
                device.label.toLowerCase().includes('guitar') ||
                device.label.toLowerCase().includes('usb audio') ||
                device.label.toLowerCase().includes('spark')
            )) {
                displayName = '🎸 ' + displayName;
            }
            
            option.textContent = displayName;
            this.elements.deviceSelect.appendChild(option);
            
        });
        
        
        
        // Make device selector visible
        this.elements.deviceSelect.style.display = 'inline-block';
        
        // Re-attach event listener after populating dropdown
        this.attachDeviceSelectListener();
        
        if (this.userSelectedDeviceId) {
            this.elements.deviceSelect.value = this.userSelectedDeviceId;
        }
        
        const currentDevice = this.audioInput.getCurrentDevice();
        if (currentDevice && this.elements.currentDevice) {
            this.elements.currentDevice.textContent = currentDevice.label || 'Unknown Device';
        }
        
        if (currentDevice && currentDevice.deviceId && this.elements.deviceSelect && !this.userSelectedDeviceId) {
            this.elements.deviceSelect.value = currentDevice.deviceId;
        }
    }

    async start() {
        if (this.isRunning) return;
        
        
        try {
            // Don't pass a specific device - let requestAudioAccess use the current selection
            // But if no device has been manually selected, it will use the detected device
            const success = await this.audioInput.requestAudioAccess();
            if (!success) {
                this.showError('Failed to access audio input');
                return;
            }
            
            if (this.pitchDetector && this.audioInput.getContext()) {
                const actualSampleRate = this.audioInput.getContext().sampleRate;
                this.pitchDetector.updateSampleRate(actualSampleRate);
            }

            // If an AudioWorklet pitch node is active, wire message handling
            this.useWorklet = this.audioInput && this.audioInput.isWorkletActive();
            if (this.useWorklet) {
                this.audioInput.onPitch((data) => {
                    // Store last result; UI updates are throttled by update loop
                    this.latestPitchData = data && typeof data.frequency === 'number' ? data : null;
                });
            }

            this.isRunning = true;
            this.updateState({ isListening: true });
            this.startProcessing();
            this.updateUI();
            
            // Update device display
            this.updateDeviceDisplay();
            
            // Refresh device selector with proper labels now that we have permission
            await this.setupDeviceSelector();
            
            if (!this.userSelectedDeviceId) {
                this.syncDeviceSelector();
            }
            
        } catch (error) {
            console.error('Failed to start tuner:', error);
            this.showError('Failed to start tuner: ' + error.message);
        }
    }

    stop() {
        if (!this.isRunning) return;
        
        
        this.isRunning = false;
        this.updateState({ isListening: false });
        
        if (this.updateInterval) {
            clearInterval(this.updateInterval);
            this.updateInterval = null;
        }
        
        if (this.audioInput) {
            this.audioInput.stop();
        }
        
        if (this.tunerDisplay) {
            this.tunerDisplay.reset();
        }
        
        if (this.debugOverlay) {
            this.debugOverlay.reset();
        }
        
        // Reset note hold system
        this.currentHeldNote = null;
        this.currentHeldOctave = null;
        this.noteHoldStartTime = 0;
        this.noteConfirmationCount = 0;
        this.consecutiveNoteReadings = [];
        this.recentFrequencies = [];
        
        this.updateUI();
    }

    startProcessing() {
        const intervalMs = 1000 / this.updateRate;
        
        this.updateInterval = setInterval(() => {
            if (this.useWorklet) {
                this.processWorkletData();
            } else {
                this.processAudio();
            }
        }, intervalMs);
        
    }

    processWorkletData() {
        if (!this.isRunning) return;
        const pitchData = this.latestPitchData;
        if (!pitchData) {
            // No data yet; show no signal via display path
            if (this.tunerDisplay) this.tunerDisplay.update({ frequency: -1, confidence: 0 });
            return;
        }

        // Update state and UI similar to processAudio
        if (pitchData.frequency > 0) {
            const stringInfo = this.detectString(pitchData.frequency);
            this.updateState({ stringIndex: stringInfo.stringIndex });
        }

        this.updateState({
            frequency: pitchData.frequency,
            note: pitchData.note,
            octave: pitchData.octave,
            cents: pitchData.cents,
            confidence: pitchData.confidence,
            targetFrequency: pitchData.targetFrequency
        });

        // Choose between worklet result and fallback if needed
        let displayData = pitchData;
        // Use same display threshold as UI
        let displayThreshold = 0.03;
        try {
            if (window.Preferences && typeof window.Preferences.get === 'function') {
                displayThreshold = window.Preferences.get('detectorDisplayThreshold') ?? displayThreshold;
            }
        } catch (_) {}

        if ((!pitchData || pitchData.frequency <= 0 || (pitchData.confidence || 0) < displayThreshold) && this.audioInput && this.pitchDetector) {
            const audioData = this.audioInput.getAudioData();
            if (audioData) {
                const fallback = this.pitchDetector.detectPitch(audioData);
                if ((fallback.confidence || 0) > (pitchData.confidence || 0)) {
                    displayData = fallback;
                }
            }
        }

        if (this.tunerDisplay) {
            this.tunerDisplay.update(displayData);
        }

        // Update debug overlay (audio levels + pitch)
        if (this.debugOverlay) {
            const audioData = this.audioInput ? this.audioInput.getAudioData() : null;
            if (audioData) {
                this.debugOverlay.updateAudioLevels(audioData, this.audioInput.getContext().sampleRate);
            }
            this.debugOverlay.updatePitchData(displayData, 0);
        }
    }

    processAudio() {
        if (!this.isRunning || !this.audioInput || !this.pitchDetector) return;
        
        const audioData = this.audioInput.getAudioData();
        if (!audioData) return;
        
        // Update debug overlay with audio levels
        if (this.debugOverlay) {
            this.debugOverlay.updateAudioLevels(audioData, this.audioInput.getContext().sampleRate);
        }
        
        const startTime = performance.now();
        const pitchData = this.pitchDetector.detectPitch(audioData);
        const processingTime = performance.now() - startTime;
        
        if (this.debugOverlay) {
            this.debugOverlay.updatePitchData(pitchData, processingTime);
        }
        
        let stabilizedPitchData = pitchData;
        if (pitchData.frequency > 0) {
            stabilizedPitchData = pitchData;
        } else {
            return;
        }
        
        // Enhanced note hold system with stability tracking
        let displayNote = stabilizedPitchData.note;
        let displayOctave = stabilizedPitchData.octave;
        
        // Add current reading to buffer
        const noteString = `${displayNote}${displayOctave}`;
        this.consecutiveNoteReadings.push(noteString);
        if (this.consecutiveNoteReadings.length > this.maxReadingsBuffer) {
            this.consecutiveNoteReadings.shift();
        }
        
        // Analyze reading stability
        const uniqueReadings = [...new Set(this.consecutiveNoteReadings)];
        const currentReadingCount = this.consecutiveNoteReadings.filter(r => r === noteString).length;
        const stabilityRatio = currentReadingCount / this.consecutiveNoteReadings.length;
        
        
        const currentTime = Date.now();
        const isNewNote = (displayNote !== this.currentHeldNote || displayOctave !== this.currentHeldOctave);
        
        if (isNewNote) {
            if (!this.currentHeldNote) {
                // No current held note - start holding if stable enough
                if (stabilityRatio >= 0.4) {
                    this.currentHeldNote = displayNote;
                    this.currentHeldOctave = displayOctave;
                    this.noteHoldStartTime = currentTime;
                    this.noteConfirmationCount = 1;
                } else {
                    displayNote = null;
                    displayOctave = null;
                }
            } else {
                const holdTimeElapsed = currentTime - this.noteHoldStartTime;
                
                // Check if new note is stable enough to consider switching
                if (stabilityRatio >= 0.5 && holdTimeElapsed >= this.minNoteHoldTime) {
                    // High stability and enough time has passed
                    this.noteConfirmationCount++;
                    
                    if (this.noteConfirmationCount >= this.minConfirmationsForChange) {
                        this.currentHeldNote = displayNote;
                        this.currentHeldOctave = displayOctave;
                        this.noteHoldStartTime = currentTime;
                        this.noteConfirmationCount = 0;
                        this.consecutiveNoteReadings = [noteString];
                    } else {
                        displayNote = this.currentHeldNote;
                        displayOctave = this.currentHeldOctave;
                    }
                } else if (holdTimeElapsed < this.minNoteHoldTime) {
                    // Still in hold period, keep showing current note
                    displayNote = this.currentHeldNote;
                    displayOctave = this.currentHeldOctave;
                    // Reset confirmation count for different note during hold period
                    this.noteConfirmationCount = 0;
                } else {
                    // Not stable enough to switch, keep showing held note
                    displayNote = this.currentHeldNote;
                    displayOctave = this.currentHeldOctave;
                }
            }
        } else {
            // Same note detected - extend hold time and reset confirmation
            this.noteConfirmationCount = 0;
            this.noteHoldStartTime = currentTime;
        }
        
        // Update state with held note (might be original or new note)
        this.updateState({
            frequency: stabilizedPitchData.frequency,
            note: displayNote,
            octave: displayOctave,
            cents: stabilizedPitchData.cents,
            confidence: stabilizedPitchData.confidence,
            targetFrequency: stabilizedPitchData.targetFrequency
        });
        
        if (pitchData.frequency > 0) {
            const stringInfo = this.detectString(pitchData.frequency);
            this.updateState({ stringIndex: stringInfo.stringIndex });
        }
        
        if (this.tunerDisplay) {
            this.tunerDisplay.update(pitchData);
        }
        
        const now = Date.now();
        if (now - this.lastLogTime > this.logInterval) {
            this.logDetection(pitchData, processingTime);
            this.lastLogTime = now;
        }
    }

    logDetection(pitchData, processingTime) {
        if (pitchData.frequency > 0) {
            const noteStr = pitchData.note && pitchData.octave !== undefined 
                ? `${pitchData.note}${pitchData.octave}` 
                : 'Unknown';
        }
    }

    detectString(frequency) {
        const tuning = Tunings.getTuning(this.currentState.selectedTuning);
        return Utils.detectString(frequency, tuning);
    }

    changeTuning(tuningKey) {
        if (Tunings.getTuning(tuningKey)) {
            this.updateState({ selectedTuning: tuningKey });
            Preferences.set('selectedTuning', tuningKey);
        }
    }

    async changeAudioDevice(deviceId) {
        if (!this.audioInput) {
            return;
        }
        
        const wasRunning = this.isRunning;
        
        if (wasRunning) {
            this.stop();
        }
        
        try {
            const success = await this.audioInput.changeDevice(deviceId);
            
            if (success) {
                const device = this.audioInput.getCurrentDevice();
                
                if (this.elements.currentDevice) {
                    const displayText = device ? device.label : 'Default';
                    this.elements.currentDevice.textContent = displayText;
                }
                
                if (this.elements.deviceSelect && device && device.deviceId) {
                    const matchingOption = Array.from(this.elements.deviceSelect.options).find(opt => 
                        opt.value === device.deviceId
                    );
                    
                    if (matchingOption) {
                        this.elements.deviceSelect.value = device.deviceId;
                    }
                }
                
                if (wasRunning) {
                    await this.start();
                }
                
                this.updateDeviceDisplay();
            }
        } catch (error) {
            console.error('Error during device change:', error);
            this.showError('Failed to change audio device: ' + error.message);
        }
    }

    toggleTheme() {
        const newTheme = Preferences.toggleTheme();
        this.updateState({ theme: newTheme });
        
        if (this.tunerDisplay) {
            this.tunerDisplay.updateTheme(newTheme);
        }
        
        Preferences.applyTheme();
    }

    updateState(newState) {
        this.currentState = { ...this.currentState, ...newState };
    }

    updateUI() {
        if (this.elements.startButton && this.elements.stopButton) {
            if (this.isRunning) {
                this.elements.startButton.style.display = 'none';
                this.elements.stopButton.style.display = 'inline-block';
            } else {
                this.elements.startButton.style.display = 'inline-block';
                this.elements.stopButton.style.display = 'none';
            }
        }
    }

    updateDeviceDisplay() {
        if (this.elements.currentDevice && this.audioInput) {
            const device = this.audioInput.getCurrentDevice();
            const deviceName = device ? device.label : 'Default Audio Input';
            this.elements.currentDevice.textContent = deviceName;
        }
    }

    syncDeviceSelector() {
        if (!this.elements.deviceSelect || !this.audioInput) {
            return;
        }
        
        const currentDevice = this.audioInput.getCurrentDevice();
        
        if (currentDevice && currentDevice.deviceId) {
            this.elements.deviceSelect.value = currentDevice.deviceId;
        }
    }

    attachDeviceSelectListener() {
        if (this.elements.deviceSelect) {
            this.elements.deviceSelect.removeEventListener('change', this.deviceChangeHandler);
            this.elements.deviceSelect.removeEventListener('click', this.deviceClickHandler);
            
            this.deviceClickHandler = (e) => {};
            
            this.deviceChangeHandler = (e) => {
                if (e.target.value) {
                    this.userSelectedDeviceId = e.target.value;
                    
                    if (this.audioInput) {
                        this.audioInput.userPreferredDeviceId = e.target.value;
                    }
                    
                    const expectedValue = e.target.value;
                    
                    this.changeAudioDevice(e.target.value).then(() => {
                        if (this.elements.deviceSelect.value !== expectedValue) {
                            this.elements.deviceSelect.value = expectedValue;
                        }
                    });
                }
            };
            
            this.elements.deviceSelect.addEventListener('click', this.deviceClickHandler);
            this.elements.deviceSelect.addEventListener('change', this.deviceChangeHandler);
        }
    }

    selectSpark2() {
        const sparkOption = Array.from(this.elements.deviceSelect.options).find(opt => 
            opt.textContent.includes('Spark 2')
        );
        if (sparkOption) {
            this.userSelectedDeviceId = sparkOption.value;
            if (this.audioInput) {
                this.audioInput.userPreferredDeviceId = sparkOption.value;
            }
            this.changeAudioDevice(sparkOption.value);
        }
    }

    showError(message) {
        console.error('App Error:', message);
        alert(message);
    }

    onPreferenceChanged(key, value) {
        switch (key) {
            case 'theme':
                if (this.tunerDisplay) {
                    this.tunerDisplay.updateTheme(value);
                }
                Preferences.applyTheme();
                break;
            case 'updateRate':
                this.updateRate = value;
                if (this.isRunning) {
                    this.stop();
                    setTimeout(() => this.start(), 100);
                }
                break;
        }
    }

    getStats() {
        return {
            app: {
                isRunning: this.isRunning,
                updateRate: this.updateRate,
                selectedTuning: this.currentState.selectedTuning
            },
            audio: this.audioInput ? {
                sampleRate: this.audioInput.getContext()?.sampleRate,
                isActive: this.audioInput.isActive(),
                deviceLabel: this.audioInput.getCurrentDevice()?.label
            } : null,
            pitchDetector: this.pitchDetector ? this.pitchDetector.getStats() : null,
            currentState: this.currentState
        };
    }
}

let app;

document.addEventListener('DOMContentLoaded', async () => {
    app = new GuitarTunerApp();
    
    const success = await app.initialize();
    
    window.app = app;
    window.tunerDisplay = app.tunerDisplay;
    window.debugOverlay = app.debugOverlay;
    window.performanceProfiler = app.performanceProfiler;
    window.testToneGenerator = app.testToneGenerator;
});

// Debug and profiling helper functions available in console
window.tunerDebug = {
    showPerformanceStats: () => {
        if (window.performanceProfiler) {
            window.performanceProfiler.logStats(true);
        }
    },
    
    analyzePerformance: () => {
        if (window.performanceProfiler) {
            const analysis = window.performanceProfiler.analyzePerformance();
            console.log('🔍 Performance Analysis:', analysis);
            return analysis;
        }
    },
    
    exportPerformanceData: () => {
        if (window.performanceProfiler) {
            return window.performanceProfiler.exportData();
        }
    },
    
    startPerformanceMonitoring: (intervalMs = 10000) => {
        if (window.performanceProfiler) {
            window.performanceProfiler.startMonitoring(intervalMs);
        }
    },
    
    stopPerformanceMonitoring: () => {
        if (window.performanceProfiler) {
            window.performanceProfiler.stopMonitoring();
        }
    },
    
    resetPerformanceData: () => {
        if (window.performanceProfiler) {
            window.performanceProfiler.reset();
        }
    },
    
    showDebugOverlay: () => {
        if (window.debugOverlay) {
            window.debugOverlay.show();
        }
    },
    
    hideDebugOverlay: () => {
        if (window.debugOverlay) {
            window.debugOverlay.hide();
        }
    },
    
    playTestTone: (frequency = 440, duration = 3000) => {
        if (window.testToneGenerator) {
            window.testToneGenerator.playTone(frequency, duration);
        }
    },
    
    runAccuracyTest: () => {
        if (window.testToneGenerator) {
            window.testToneGenerator.runAccuracyTest();
        }
    },
    
    sweepFrequencies: (startFreq = 70, endFreq = 400, duration = 10000) => {
        if (window.testToneGenerator) {
            window.testToneGenerator.sweepFrequencies(startFreq, endFreq, duration);
        }
    },
    
    getAppStats: () => {
        if (window.app) {
            return window.app.getStats();
        }
    }
};
