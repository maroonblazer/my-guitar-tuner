class AudioInput {
    constructor() {
        this.audioContext = null;
        this.mediaStream = null;
        this.source = null;
        this.analyser = null;
        this.isListening = false;
        this.currentDevice = null;
        this.availableDevices = [];
        this.userPreferredDeviceId = null; // Track user's device selection
        
        this.constraints = {
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                channelCount: 1
            }
        };
        
        this.idealConstraints = {
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                latency: { ideal: 0.01 },
                sampleRate: { ideal: 48000 },
                channelCount: 1
            }
        };
    }

    async initialize() {
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            
            // Start with default sample rate to avoid conflicts
            // We'll recreate with correct rate once we know the MediaStream rate
            this.audioContext = new AudioContext({
                latencyHint: 'interactive'
            });
            
            console.log('Initial AudioContext created with default sample rate:', this.audioContext.sampleRate);

            await this.enumerateDevices();
            console.log('Audio input initialized successfully');
            return true;
        } catch (error) {
            console.error('Failed to initialize audio input:', error);
            return false;
        }
    }

    async enumerateDevices() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            this.availableDevices = devices.filter(device => device.kind === 'audioinput');
            
            console.log('Available audio input devices:');
            this.availableDevices.forEach((device, index) => {
                console.log(`${index}: "${device.label}" (ID: ${device.deviceId.substr(0, 16)}...)`);
                console.log(`  - Kind: ${device.kind}, GroupId: ${device.groupId}`);
            });

            console.log(`Total audio input devices found: ${this.availableDevices.length}`);
            this.detectFocusriteDevice();
            return this.availableDevices;
        } catch (error) {
            console.error('Failed to enumerate devices:', error);
            return [];
        }
    }

    detectFocusriteDevice() {
        console.log('🔍 Searching for preferred audio devices among:', this.availableDevices.length, 'devices');
        this.availableDevices.forEach((device, index) => {
            console.log(`  [${index}] "${device.label}" (ID: ${device.deviceId.substr(0,16)}...)`);
            console.log(`      Kind: ${device.kind}, GroupId: ${device.groupId.substr(0,16)}...`);
        });
        
        // First, try to find Spark 2 (guitar device - higher priority)
        console.log('🎸 Looking for Spark 2 USB Audio device...');
        const sparkDevice = this.availableDevices.find(device => {
            if (!device.label) {
                console.log(`  - Skipping device with no label (ID: ${device.deviceId.substr(0,16)}...)`);
                return false;
            }
            
            const label = device.label.toLowerCase();
            const isSparkDevice = label.includes('spark') && label.includes('usb audio');
            console.log(`  - Checking "${device.label}": spark=${label.includes('spark')}, usb audio=${label.includes('usb audio')}, match=${isSparkDevice}`);
            return isSparkDevice;
        });

        if (sparkDevice) {
            console.log('✅ Guitar device (Spark 2) detected:', sparkDevice.label);
            console.log('   Device ID:', sparkDevice.deviceId);
            console.log('   Group ID:', sparkDevice.groupId);
            this.currentDevice = sparkDevice;
            return sparkDevice;
        } else {
            console.log('❌ No Spark 2 device found');
        }
        
        // Fallback to Focusrite devices
        console.log('🔍 Looking for Focusrite devices...');
        const focusriteDevice = this.availableDevices.find(device => {
            if (!device.label) {
                console.log(`  - Skipping device with no label (ID: ${device.deviceId.substr(0,16)}...)`);
                return false;
            }
            
            const label = device.label.toLowerCase();
            const isFocusrite = (
                label.includes('focusrite') || 
                label.includes('clarett') ||
                label.includes('scarlett') ||
                label.includes('usb audio codec') || // Sometimes shows as this
                label.includes('usb audio device')
            );
            console.log(`  - Checking "${device.label}": focusrite=${label.includes('focusrite')}, clarett=${label.includes('clarett')}, scarlett=${label.includes('scarlett')}, match=${isFocusrite}`);
            return isFocusrite;
        });

        if (focusriteDevice) {
            console.log('✅ Audio Interface (Focusrite) detected:', focusriteDevice.label);
            console.log('   Device ID:', focusriteDevice.deviceId);
            console.log('   Group ID:', focusriteDevice.groupId);
            this.currentDevice = focusriteDevice;
            return focusriteDevice;
        } else {
            console.log('❌ No Focusrite device found');
        }
        
        // Summary of detection results
        console.log('📋 Device Detection Summary:');
        console.log('   Total devices found:', this.availableDevices.length);
        console.log('   Spark 2 devices found:', this.availableDevices.filter(d => d.label && d.label.toLowerCase().includes('spark')).length);
        console.log('   Focusrite devices found:', this.availableDevices.filter(d => d.label && (d.label.toLowerCase().includes('focusrite') || d.label.toLowerCase().includes('clarett') || d.label.toLowerCase().includes('scarlett'))).length);
        console.log('   Unlabeled devices:', this.availableDevices.filter(d => !d.label || d.label.trim() === '').length);
        
        console.log('ℹ️ No preferred audio device detected, will use system default');
        this.currentDevice = null;
        return null;
    }

    async requestAudioAccess(deviceId = null) {
        try {
            if (this.audioContext.state === 'suspended') {
                await this.audioContext.resume();
            }

            let constraints = { ...this.idealConstraints };
            
            // Only add deviceId constraint if explicitly requested or if we have a verified device
            if (deviceId) {
                console.log('🎯 Using specific deviceId:', deviceId.substr(0,16) + '...');
                constraints.audio.deviceId = { exact: deviceId };
            } else if (this.userPreferredDeviceId) {
                console.log('👤 Using user-preferred device:', this.userPreferredDeviceId.substr(0,16) + '...');
                const userDevice = this.availableDevices.find(d => d.deviceId === this.userPreferredDeviceId);
                console.log('   Device name:', userDevice ? userDevice.label : 'Unknown');
                constraints.audio.deviceId = { exact: this.userPreferredDeviceId };
            } else if (this.currentDevice && this.currentDevice.deviceId) {
                console.log('🔍 Using auto-detected device:', this.currentDevice.label);
                console.log('   Device ID:', this.currentDevice.deviceId.substr(0,16) + '...');
                constraints.audio.deviceId = { exact: this.currentDevice.deviceId };
            } else {
                console.log('🔧 Using system default audio input device');
            }

            console.log('Attempting audio access with constraints:', JSON.stringify(constraints, null, 2));
            
            try {
                this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
                console.log('✅ Audio access granted with ideal constraints');
                
                // Log details about the acquired stream
                const audioTrack = this.mediaStream.getAudioTracks()[0];
                if (audioTrack) {
                    const settings = audioTrack.getSettings();
                    console.log('📊 Audio stream settings:');
                    console.log('   Device ID:', settings.deviceId ? settings.deviceId.substr(0,16) + '...' : 'Unknown');
                    console.log('   Label:', audioTrack.label);
                    console.log('   Sample Rate:', settings.sampleRate, 'Hz');
                    console.log('   Channel Count:', settings.channelCount);
                    console.log('   Echo Cancellation:', settings.echoCancellation);
                    console.log('   Noise Suppression:', settings.noiseSuppression);
                    console.log('   Auto Gain Control:', settings.autoGainControl);
                }
            } catch (idealError) {
                console.warn('❌ Ideal constraints failed:', idealError.name, idealError.message);
                
                // Try with minimal constraints (no deviceId to avoid constraint errors)
                constraints = {
                    audio: {
                        echoCancellation: false,
                        noiseSuppression: false,
                        autoGainControl: false
                    }
                };
                
                // Only add deviceId if it was explicitly requested
                if (deviceId) {
                    constraints.audio.deviceId = { exact: deviceId };
                }
                // Don't use auto-detected device in fallback - it might be causing the issue
                
                console.log('Trying minimal constraints:', JSON.stringify(constraints, null, 2));
                
                try {
                    this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
                    console.log('✅ Audio access granted with minimal constraints');
                } catch (minimalError) {
                    console.error('❌ Minimal constraints also failed:', minimalError.name, minimalError.message);
                    
                    // Try with just audio: true
                    console.log('Trying basic audio: true');
                    this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    console.log('✅ Audio access granted with basic audio: true');
                }
            }
            
            // Re-enumerate devices now that we have permission - labels should be visible
            console.log('Re-enumerating devices after permission granted...');
            await this.enumerateDevices();
            
            // Only auto-switch to detected device if no user preference is set
            if (this.currentDevice && !deviceId && !this.userPreferredDeviceId) {
                const audioTrack = this.mediaStream.getAudioTracks()[0];
                const trackSettings = audioTrack ? audioTrack.getSettings() : null;
                
                if (trackSettings && trackSettings.deviceId !== this.currentDevice.deviceId) {
                    console.log(`🔄 Auto-switching from ${trackSettings.deviceId?.substr(0,16)}... to ${this.currentDevice.label}`);
                    
                    // Stop current stream
                    this.mediaStream.getTracks().forEach(track => track.stop());
                    
                    // Request with correct device
                    const correctConstraints = { ...this.idealConstraints };
                    correctConstraints.audio.deviceId = { exact: this.currentDevice.deviceId };
                    
                    console.log(`Requesting audio with ${this.currentDevice.label} device...`);
                    this.mediaStream = await navigator.mediaDevices.getUserMedia(correctConstraints);
                    console.log(`✅ Successfully auto-switched to ${this.currentDevice.label}`);
                }
            } else if (this.userPreferredDeviceId) {
                console.log('🔧 Respecting user device preference, not auto-switching');
            }
            
            // Check if we need to recreate AudioContext with matching sample rate
            const audioTrack = this.mediaStream.getAudioTracks()[0];
            if (audioTrack) {
                const trackSettings = audioTrack.getSettings();
                console.log('MediaStream audio settings:', trackSettings);
                
                if (trackSettings.sampleRate && trackSettings.sampleRate !== this.audioContext.sampleRate) {
                    console.log(`Sample rate mismatch: AudioContext=${this.audioContext.sampleRate}Hz, MediaStream=${trackSettings.sampleRate}Hz`);
                    console.log('Recreating AudioContext with matching sample rate...');
                    
                    // Close existing context
                    await this.audioContext.close();
                    
                    // Create new context with matching sample rate
                    const AudioContext = window.AudioContext || window.webkitAudioContext;
                    this.audioContext = new AudioContext({
                        sampleRate: trackSettings.sampleRate,
                        latencyHint: 'interactive'
                    });
                    
                    console.log('New AudioContext created with sample rate:', this.audioContext.sampleRate);
                }
            }
            
            this.source = this.audioContext.createMediaStreamSource(this.mediaStream);
            this.analyser = this.audioContext.createAnalyser();
            
            this.analyser.fftSize = 4096;
            this.analyser.smoothingTimeConstant = 0.0;
            this.analyser.minDecibels = -90;
            this.analyser.maxDecibels = -10;

            this.source.connect(this.analyser);

            this.isListening = true;
            console.log('Audio access granted successfully');
            console.log('Sample rate:', this.audioContext.sampleRate);
            console.log('Buffer size:', this.analyser.fftSize);
            
            return true;

        } catch (error) {
            this.handleAudioError(error);
            return false;
        }
    }

    handleAudioError(error) {
        console.error('Audio error:', error);
        
        let message;
        switch (error.name) {
            case 'NotAllowedError':
                message = 'Microphone access denied. Please allow access to use the tuner.';
                break;
            case 'NotFoundError':
                message = 'No audio input device found. Please connect a microphone or audio interface.';
                break;
            case 'NotReadableError':
                message = 'Audio device is already in use by another application.';
                break;
            case 'OverconstrainedError':
                message = 'Audio device does not meet the required specifications.';
                break;
            default:
                message = `Audio error: ${error.message}`;
        }

        if (window.app) {
            window.app.showError(message);
        } else {
            alert(message);
        }
    }

    getAudioData() {
        if (!this.analyser || !this.isListening) {
            return null;
        }

        const bufferLength = this.analyser.fftSize;
        const dataArray = new Float32Array(bufferLength);
        this.analyser.getFloatTimeDomainData(dataArray);

        return {
            timeData: dataArray,
            sampleRate: this.audioContext.sampleRate,
            bufferSize: bufferLength
        };
    }

    getRMSLevel() {
        if (!this.analyser || !this.isListening) {
            return 0;
        }

        const bufferLength = this.analyser.fftSize;
        const dataArray = new Float32Array(bufferLength);
        this.analyser.getFloatTimeDomainData(dataArray);

        let sumSquares = 0;
        for (let i = 0; i < bufferLength; i++) {
            sumSquares += dataArray[i] * dataArray[i];
        }

        const rms = Math.sqrt(sumSquares / bufferLength);
        return rms;
    }

    stop() {
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(track => track.stop());
            this.mediaStream = null;
        }

        if (this.source) {
            this.source.disconnect();
            this.source = null;
        }

        if (this.analyser) {
            this.analyser.disconnect();
            this.analyser = null;
        }

        this.isListening = false;
        console.log('Audio input stopped');
    }

    async changeDevice(deviceId) {
        console.log(`🔧 AudioInput.changeDevice called with: ${deviceId}`);
        console.log(`🔧 Available devices:`, this.availableDevices.map(d => `${d.label} (${d.deviceId.substr(0,16)}...)`));
        
        const wasListening = this.isListening;
        console.log(`🔧 Was listening: ${wasListening}`);
        
        if (wasListening) {
            console.log('🔧 Stopping current audio stream...');
            this.stop();
        }

        console.log('🔧 Requesting audio access with new device...');
        const success = await this.requestAudioAccess(deviceId);
        console.log(`🔧 Audio access result: ${success}`);
        
        if (success) {
            const selectedDevice = this.availableDevices.find(d => d.deviceId === deviceId);
            console.log(`🔧 Found selected device:`, selectedDevice);
            this.currentDevice = selectedDevice;
            this.userPreferredDeviceId = deviceId; // Remember user's choice
            console.log('✅ Switched to device:', selectedDevice ? selectedDevice.label : 'Default');
            console.log('🔧 User preferred device set to:', this.userPreferredDeviceId);
            
            // Verify what device we're actually using
            const actualDevice = this.getCurrentDevice();
            console.log('🔧 Actual active device after switch:', actualDevice);
        } else {
            console.error('🔧 Failed to get audio access for device:', deviceId);
        }

        return success;
    }

    getContext() {
        return this.audioContext;
    }

    getCurrentDevice() {
        // Try to get device info from active MediaStream first
        if (this.mediaStream) {
            const audioTrack = this.mediaStream.getAudioTracks()[0];
            if (audioTrack) {
                const trackSettings = audioTrack.getSettings();
                const trackLabel = audioTrack.label;
                
                console.log(`📱 Active track: "${trackLabel}", deviceId: ${trackSettings.deviceId?.substr(0,16)}...`);
                
                if (trackLabel && trackLabel.trim() !== '') {
                    const activeDevice = {
                        label: trackLabel,
                        deviceId: trackSettings.deviceId || 'unknown'
                    };
                    
                    // Update currentDevice to match what's actually active
                    if (trackSettings.deviceId) {
                        const matchingDevice = this.availableDevices.find(d => d.deviceId === trackSettings.deviceId);
                        if (matchingDevice) {
                            this.currentDevice = matchingDevice;
                        }
                    }
                    
                    return activeDevice;
                }
            }
        }
        
        // Fallback to detected device
        console.log(`📱 Using fallback device: ${this.currentDevice?.label || 'None'}`);
        return this.currentDevice;
    }

    getAvailableDevices() {
        return this.availableDevices;
    }

    isActive() {
        return this.isListening;
    }
}