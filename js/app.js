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
        this.minNoteHoldTime = 800; // Reduced hold time for better responsiveness
        this.noteConfirmationCount = 0;
        this.minConfirmationsForChange = 2; // Reduced confirmations needed
        this.consecutiveNoteReadings = []; // Track recent note readings for stability
        this.maxReadingsBuffer = 5; // Keep last 5 readings
        
        // Track user device selection to prevent auto-override
        this.userSelectedDeviceId = null;
    }

    async initialize() {
        console.log('Initializing Guitar Tuner App...');
        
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
            
            console.log('Guitar Tuner App initialized successfully');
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
            currentDevice: document.getElementById('currentDevice'),
            deviceInfo: document.getElementById('deviceInfo')
        };

        Object.keys(this.elements).forEach(key => {
            if (!this.elements[key]) {
                console.warn(`Element not found: ${key}`);
            }
        });
    }

    setupEventListeners() {
        if (this.elements.startButton) {
            this.elements.startButton.addEventListener('click', () => this.start());
        }
        
        if (this.elements.stopButton) {
            this.elements.stopButton.addEventListener('click', () => {
                console.log('🛑 Stop button clicked by user');
                this.stop();
            });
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
        
        window.addEventListener('beforeunload', () => {
            console.log('⚠️ Page unloading, stopping tuner...');
            this.stop();
        });
        
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.isRunning) {
                console.log('Page hidden, continuing tuner...');
            } else if (!document.hidden && this.isRunning) {
                console.log('Page visible, tuner active');
            }
        });
    }

    loadPreferences() {
        const prefs = Preferences.load();
        this.updateRate = prefs.updateRate || 15;
        this.currentState.theme = prefs.theme;
        this.currentState.selectedTuning = prefs.selectedTuning;
        
        if (this.tunerDisplay) {
            this.tunerDisplay.updateTheme(prefs.theme);
        }
        
        console.log('Preferences loaded:', prefs);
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
        
        console.log('🔧 setupDeviceSelector called - this will reset the dropdown!');
        console.log('🔧 Current dropdown value before reset:', this.elements.deviceSelect.value);
        console.log('🔧 User selected device ID:', this.userSelectedDeviceId);
        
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
            
            console.log(`📱 Device ${index}: "${device.label}" → "${displayName}" (ID: ${device.deviceId.substr(0,16)}...)`);
        });
        
        console.log(`🔧 Total options in dropdown: ${this.elements.deviceSelect.options.length}`);
        
        // Debug dropdown structure
        console.log('🔧 Dropdown element:', this.elements.deviceSelect);
        console.log('🔧 Dropdown current value:', this.elements.deviceSelect.value);
        
        // Test if we can programmatically change the dropdown
        setTimeout(() => {
            const sparkOption = Array.from(this.elements.deviceSelect.options).find(opt => 
                opt.textContent.includes('Spark 2')
            );
            if (sparkOption) {
                console.log('🔧 Found Spark 2 option:', sparkOption.value);
                console.log('🔧 To manually select Spark 2, run: window.app.selectSpark2()');
                // Don't auto-select, just log that we found it
            }
        }, 1000);
        
        // Make device selector visible
        this.elements.deviceSelect.style.display = 'inline-block';
        
        // Re-attach event listener after populating dropdown
        this.attachDeviceSelectListener();
        
        // Restore user's device selection if they had one
        if (this.userSelectedDeviceId) {
            console.log('🔧 Restoring user device selection:', this.userSelectedDeviceId.substr(0,16) + '...');
            this.elements.deviceSelect.value = this.userSelectedDeviceId;
            console.log('🔧 Dropdown restored to:', this.elements.deviceSelect.selectedOptions[0]?.text);
        }
        
        const currentDevice = this.audioInput.getCurrentDevice();
        if (currentDevice && this.elements.currentDevice) {
            this.elements.currentDevice.textContent = currentDevice.label || 'Unknown Device';
        }
        
        // Set dropdown to show currently active device (only if user hasn't selected one)
        if (currentDevice && currentDevice.deviceId && this.elements.deviceSelect && !this.userSelectedDeviceId) {
            this.elements.deviceSelect.value = currentDevice.deviceId;
            console.log(`📱 Dropdown set to current device: ${currentDevice.label}`);
        }
        
        console.log(`📱 ${devices.length} audio devices available in selector`);
    }

    async start() {
        if (this.isRunning) return;
        
        console.log('Starting guitar tuner...');
        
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
                console.log('Pitch detector updated to sample rate:', actualSampleRate);
            }
            
            this.isRunning = true;
            this.updateState({ isListening: true });
            this.startProcessing();
            this.updateUI();
            
            // Update device display
            this.updateDeviceDisplay();
            
            // Refresh device selector with proper labels now that we have permission
            await this.setupDeviceSelector();
            
            // Only sync dropdown if user hasn't manually selected a device
            if (!this.userSelectedDeviceId) {
                this.syncDeviceSelector();
            }
            
            console.log('Guitar tuner started successfully');
            console.log('Sample rate:', this.audioInput.getContext().sampleRate);
            
        } catch (error) {
            console.error('Failed to start tuner:', error);
            this.showError('Failed to start tuner: ' + error.message);
        }
    }

    stop() {
        if (!this.isRunning) return;
        
        console.log('Stopping guitar tuner...');
        console.trace('Stop called from:'); // Debug trace
        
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
        console.log('Guitar tuner stopped');
    }

    startProcessing() {
        const intervalMs = 1000 / this.updateRate;
        
        this.updateInterval = setInterval(() => {
            this.processAudio();
        }, intervalMs);
        
        console.log(`Started processing at ${this.updateRate}Hz (${intervalMs}ms intervals)`);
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
        
        console.log(`🔧 Raw pitch data from detector: freq=${pitchData.frequency}, conf=${pitchData.confidence}, note=${pitchData.note}${pitchData.octave}`);
        
        // Update debug overlay with pitch data
        if (this.debugOverlay) {
            this.debugOverlay.updatePitchData(pitchData, processingTime);
        }
        
        if (processingTime > 5) {
            console.warn(`Slow pitch detection: ${processingTime.toFixed(1)}ms`);
        }
        
        // Simplified stabilization for guitar plucks
        let stabilizedPitchData = pitchData;
        if (pitchData.frequency > 0) {
            // For guitar plucks, accept single valid reading
            console.log(`✅ Direct reading: ${pitchData.frequency.toFixed(1)}Hz (${pitchData.note}${pitchData.octave})`);
            stabilizedPitchData = pitchData;
        } else {
            return; // No valid frequency detected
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
        
        // Debug: log what we received (less frequently)
        if (Math.random() < 0.3) {
            console.log(`🔧 Note stability: ${noteString} (${currentReadingCount}/${this.consecutiveNoteReadings.length}, ${(stabilityRatio*100).toFixed(0)}% stable)`);
        }
        
        const currentTime = Date.now();
        const isNewNote = (displayNote !== this.currentHeldNote || displayOctave !== this.currentHeldOctave);
        
        if (isNewNote) {
            if (!this.currentHeldNote) {
                // No current held note - start holding if stable enough
                if (stabilityRatio >= 0.6) { // At least 60% of recent readings match
                    this.currentHeldNote = displayNote;
                    this.currentHeldOctave = displayOctave;
                    this.noteHoldStartTime = currentTime;
                    this.noteConfirmationCount = 1;
                    console.log(`🎵 Starting to hold note: ${displayNote}${displayOctave} (${(stabilityRatio*100).toFixed(0)}% stable)`);
                } else {
                    // Not stable enough yet, don't display anything
                    displayNote = null;
                    displayOctave = null;
                }
            } else {
                const holdTimeElapsed = currentTime - this.noteHoldStartTime;
                
                // Check if new note is stable enough to consider switching
                if (stabilityRatio >= 0.8 && holdTimeElapsed >= this.minNoteHoldTime) {
                    // High stability and enough time has passed
                    this.noteConfirmationCount++;
                    
                    if (this.noteConfirmationCount >= this.minConfirmationsForChange) {
                        console.log(`🔄 Switching from ${this.currentHeldNote}${this.currentHeldOctave} to ${displayNote}${displayOctave} (${(stabilityRatio*100).toFixed(0)}% stable)`);
                        this.currentHeldNote = displayNote;
                        this.currentHeldOctave = displayOctave;
                        this.noteHoldStartTime = currentTime;
                        this.noteConfirmationCount = 0;
                        this.consecutiveNoteReadings = [noteString]; // Reset buffer with new note
                    } else {
                        // Keep showing held note while confirming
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
            console.log(`🔧 Updating tuner display with: freq=${pitchData.frequency}, conf=${pitchData.confidence}, note=${pitchData.note}${pitchData.octave}`);
            this.tunerDisplay.update(pitchData);
        } else {
            console.error('🔧 No tuner display available!');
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
            const centsStr = pitchData.cents ? Utils.formatCents(pitchData.cents, true) : '0';
            
            const confidencePercent = Math.min(100, pitchData.confidence * 100).toFixed(0);
            console.log(`🎵 ${noteStr} | ${Utils.formatFrequency(pitchData.frequency)}Hz | ${centsStr}¢ | Conf: ${confidencePercent}% | Processing: ${processingTime.toFixed(1)}ms`);
            
            if (this.currentState.stringIndex >= 0) {
                const stringNames = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
                console.log(`🎸 String: ${stringNames[this.currentState.stringIndex]} (${this.currentState.stringIndex + 1})`);
            }
        } else if (pitchData.silent) {
            console.log('🔇 No signal detected (silent)');
        } else {
            console.log(`📊 Low confidence: ${(pitchData.confidence * 100).toFixed(0)}%`);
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
            console.log('Tuning changed to:', Tunings.getTuning(tuningKey).name);
        }
    }

    async changeAudioDevice(deviceId) {
        console.log(`🔧 changeAudioDevice called with deviceId: ${deviceId}`);
        
        if (!this.audioInput) {
            console.error('🔧 No audioInput available');
            return;
        }
        
        const wasRunning = this.isRunning;
        console.log(`🔧 Tuner was running: ${wasRunning}`);
        
        if (wasRunning) {
            console.log('🔧 Stopping tuner before device change...');
            this.stop();
        }
        
        try {
            console.log('🔧 Calling audioInput.changeDevice()...');
            const success = await this.audioInput.changeDevice(deviceId);
            console.log(`🔧 Device change result: ${success}`);
            
            if (success) {
                const device = this.audioInput.getCurrentDevice();
                console.log(`🔧 Device after change:`, device);
                
                if (this.elements.currentDevice) {
                    const displayText = device ? device.label : 'Default';
                    this.elements.currentDevice.textContent = displayText;
                    console.log(`🔧 Updated currentDevice display to: "${displayText}"`);
                }
                
                // Update dropdown selection to show the current device
                if (this.elements.deviceSelect && device && device.deviceId) {
                    console.log(`🔧 Setting dropdown value to: ${device.deviceId.substr(0,16)}...`);
                    
                    // Find the option that matches the device ID
                    const matchingOption = Array.from(this.elements.deviceSelect.options).find(opt => 
                        opt.value === device.deviceId
                    );
                    
                    if (matchingOption) {
                        this.elements.deviceSelect.value = device.deviceId;
                        console.log(`🔧 Dropdown updated to show: "${matchingOption.textContent}"`);
                        console.log(`🔧 Dropdown value is now: ${this.elements.deviceSelect.value}`);
                    } else {
                        console.error(`🔧 Could not find dropdown option for device: ${device.deviceId.substr(0,16)}...`);
                        console.log('🔧 Available options:', Array.from(this.elements.deviceSelect.options).map(opt => `${opt.textContent} (${opt.value.substr(0,16)}...)`));
                    }
                }
                
                if (wasRunning) {
                    console.log('🔧 Restarting tuner...');
                    await this.start();
                }
                
                console.log('✅ Audio device changed successfully to:', device ? device.label : 'Default');
                
                // Force UI update to show the correct device
                this.updateDeviceDisplay();
            } else {
                console.error('🔧 Device change failed - success was false');
            }
        } catch (error) {
            console.error('🔧 Error during device change:', error);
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
        console.log('Theme changed to:', newTheme);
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
            console.log('Device display updated:', deviceName);
        }
    }

    syncDeviceSelector() {
        if (!this.elements.deviceSelect || !this.audioInput) {
            console.log('🔧 syncDeviceSelector: Missing elements');
            return;
        }
        
        const currentDevice = this.audioInput.getCurrentDevice();
        console.log(`🔧 syncDeviceSelector: current device is:`, currentDevice);
        
        if (currentDevice && currentDevice.deviceId) {
            console.log(`🔧 Setting dropdown value to: ${currentDevice.deviceId.substr(0,16)}...`);
            this.elements.deviceSelect.value = currentDevice.deviceId;
            console.log(`🔧 Dropdown value after setting: ${this.elements.deviceSelect.value}`);
            console.log(`📱 Synced dropdown to active device: ${currentDevice.label}`);
        } else {
            console.log('📱 No current device to sync dropdown to');
        }
    }

    attachDeviceSelectListener() {
        if (this.elements.deviceSelect) {
            console.log('🔧 Attaching device select event listener');
            
            // Remove any existing listeners to prevent duplicates
            this.elements.deviceSelect.removeEventListener('change', this.deviceChangeHandler);
            this.elements.deviceSelect.removeEventListener('click', this.deviceClickHandler);
            
            // Create bound handlers so we can remove them later
            this.deviceClickHandler = (e) => {
                console.log('🔧 Device select clicked');
            };
            
            this.deviceChangeHandler = (e) => {
                console.log('🔧 *** DROPDOWN CHANGE EVENT FIRED ***');
                console.log('🔧 Device selector changed to:', e.target.value);
                console.log('🔧 Selected device text:', e.target.selectedOptions[0]?.text);
                console.log('🔧 Dropdown value before processing:', this.elements.deviceSelect.value);
                
                if (e.target.value) {
                    // Track that user manually selected a device
                    this.userSelectedDeviceId = e.target.value;
                    console.log('🔧 User selected device ID stored:', this.userSelectedDeviceId);
                    
                    // Also set it in the audioInput
                    if (this.audioInput) {
                        this.audioInput.userPreferredDeviceId = e.target.value;
                    }
                    
                    // Store the expected dropdown value BEFORE calling changeAudioDevice
                    const expectedValue = e.target.value;
                    const expectedText = e.target.selectedOptions[0]?.text;
                    console.log(`🔧 Expected dropdown to show: "${expectedText}" (${expectedValue.substr(0,16)}...)`);
                    
                    this.changeAudioDevice(e.target.value).then(() => {
                        // Check dropdown value after device change completes
                        console.log('🔧 After device change - dropdown value:', this.elements.deviceSelect.value);
                        console.log('🔧 After device change - dropdown text:', this.elements.deviceSelect.selectedOptions[0]?.text);
                        
                        // Force set the dropdown value if it got reset
                        if (this.elements.deviceSelect.value !== expectedValue) {
                            console.log('🔧 Dropdown was reset! Force-setting it back...');
                            this.elements.deviceSelect.value = expectedValue;
                            console.log('🔧 Force-set dropdown value to:', this.elements.deviceSelect.value);
                        }
                    });
                } else {
                    console.log('🔧 No value selected in dropdown');
                }
            };
            
            // Add the event listeners
            this.elements.deviceSelect.addEventListener('click', this.deviceClickHandler);
            this.elements.deviceSelect.addEventListener('change', this.deviceChangeHandler);
            
            console.log('🔧 Device select listeners attached successfully');
        } else {
            console.error('🔧 Device select element NOT found!');
        }
    }

    // Manual method to select Spark 2 for debugging
    selectSpark2() {
        console.log('🔧 Manual Spark 2 selection triggered');
        const sparkOption = Array.from(this.elements.deviceSelect.options).find(opt => 
            opt.textContent.includes('Spark 2')
        );
        if (sparkOption) {
            console.log('🔧 Manually selecting Spark 2 device');
            this.userSelectedDeviceId = sparkOption.value;
            if (this.audioInput) {
                this.audioInput.userPreferredDeviceId = sparkOption.value;
            }
            this.changeAudioDevice(sparkOption.value);
        } else {
            console.error('🔧 Spark 2 option not found in dropdown');
        }
    }

    showError(message) {
        console.error('App Error:', message);
        alert(message);
    }

    onPreferenceChanged(key, value) {
        console.log('⚙️ Preference changed:', key, value);
        
        switch (key) {
            case 'theme':
                if (this.tunerDisplay) {
                    this.tunerDisplay.updateTheme(value);
                }
                break;
            case 'updateRate':
                this.updateRate = value;
                if (this.isRunning) {
                    console.log('🔄 Restarting tuner due to updateRate change...');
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
    console.log('🎸 Guitar Tuner Web App Starting...');
    
    app = new GuitarTunerApp();
    window.app = app;
    window.tunerDisplay = app.tunerDisplay;
    window.debugOverlay = app.debugOverlay;
    window.performanceProfiler = app.performanceProfiler;
    window.testToneGenerator = app.testToneGenerator;
    
    const success = await app.initialize();
    if (success) {
        console.log('✅ Guitar Tuner ready!');
        console.log('Click "Start Tuning" to begin.');
    } else {
        console.error('❌ Failed to initialize Guitar Tuner');
    }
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

console.log('🔧 Debug tools available:');
console.log('  tunerDebug.showPerformanceStats() - Show performance metrics');
console.log('  tunerDebug.analyzePerformance() - Analyze performance issues');
console.log('  tunerDebug.showDebugOverlay() - Show debug overlay');
console.log('  tunerDebug.playTestTone(freq, duration) - Play test tone');
console.log('  tunerDebug.runAccuracyTest() - Test pitch detection accuracy');
console.log('  tunerDebug.sweepFrequencies() - Frequency sweep test');
console.log('  tunerDebug.getAppStats() - Get app statistics');