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
        
        // AudioWorklet integration
        this.pitchNode = null;
        this.silentGain = null; // Keep worklet node alive without audible output
        this.workletEnabled = true;
        
        this.constraints = {
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                channelCount: { ideal: 2 }
            }
        };
        
        this.idealConstraints = {
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                latency: { ideal: 0.01 },
                sampleRate: { ideal: 44100 },
                channelCount: { ideal: 2 }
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
            
            await this.enumerateDevices();
            return true;
        } catch (error) {
            console.error('Failed to initialize audio input:', error);
            return false;
        }
    }

    async setupPitchWorklet() {
        try {
            if (!this.audioContext || !this.source) return false;
            if (!('audioWorklet' in this.audioContext)) return false;

            // Honor preferences if available
            try {
                if (window.Preferences) {
                    const pref = window.Preferences.get('enableWorklet');
                    if (typeof pref === 'boolean') this.workletEnabled = pref;
                }
            } catch (_) {}

            if (!this.workletEnabled) return false;

            // Load worklet module
            await this.audioContext.audioWorklet.addModule('js/pitch-processor.worklet.js');

            this.pitchNode = new AudioWorkletNode(this.audioContext, 'pitch-processor');
            // Optional: forward configuration
            this.pitchNode.port.postMessage({
                type: 'config',
                minFrequency: 70,
                maxFrequency: 400,
                confidenceThreshold: 0.03
            });

            // Ensure node stays in graph with silence
            this.silentGain = this.audioContext.createGain();
            this.silentGain.gain.value = 0;

            // Connect graph: source -> [analyser, pitchNode]
            this.source.connect(this.pitchNode);
            this.pitchNode.connect(this.silentGain);
            this.silentGain.connect(this.audioContext.destination);

            return true;
        } catch (err) {
            console.warn('AudioWorklet setup failed, falling back to main-thread detection:', err);
            this.disposeWorklet();
            return false;
        }
    }

    disposeWorklet() {
        try {
            if (this.pitchNode) {
                try { this.pitchNode.disconnect(); } catch(_) {}
            }
            if (this.silentGain) {
                try { this.silentGain.disconnect(); } catch(_) {}
            }
        } finally {
            this.pitchNode = null;
            this.silentGain = null;
        }
    }

    async enumerateDevices() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            this.availableDevices = devices.filter(device => device.kind === 'audioinput');
            
            this.detectFocusriteDevice();
            return this.availableDevices;
        } catch (error) {
            console.error('Failed to enumerate devices:', error);
            return [];
        }
    }

    detectFocusriteDevice() {
        const sparkDevice = this.availableDevices.find(device => {
            if (!device.label) return false;
            const label = device.label.toLowerCase();
            return label.includes('spark') && label.includes('usb audio');
        });

        if (sparkDevice) {
            this.currentDevice = sparkDevice;
            return sparkDevice;
        }
        
        const focusriteDevice = this.availableDevices.find(device => {
            if (!device.label) return false;
            const label = device.label.toLowerCase();
            return (
                label.includes('focusrite') || 
                label.includes('clarett') ||
                label.includes('scarlett') ||
                label.includes('usb audio codec') ||
                label.includes('usb audio device')
            );
        });

        if (focusriteDevice) {
            this.currentDevice = focusriteDevice;
            return focusriteDevice;
        }
        
        this.currentDevice = null;
        return null;
    }

    async requestAudioAccess(deviceId = null) {
        try {
            if (this.audioContext.state === 'suspended') {
                await this.audioContext.resume();
            }

            let constraints = { ...this.idealConstraints };
            
            if (deviceId) {
                constraints.audio.deviceId = { exact: deviceId };
            } else if (this.userPreferredDeviceId) {
                constraints.audio.deviceId = { exact: this.userPreferredDeviceId };
            } else if (this.currentDevice && this.currentDevice.deviceId) {
                constraints.audio.deviceId = { exact: this.currentDevice.deviceId };
            }

            
            try {
                this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
            } catch (idealError) {
                
                // Try with minimal constraints (no deviceId to avoid constraint errors)
                constraints = {
                    audio: {
                        echoCancellation: false,
                        noiseSuppression: false,
                        autoGainControl: false,
                        channelCount: { ideal: 2 }
                    }
                };
                
                // Only add deviceId if it was explicitly requested
                if (deviceId) {
                    constraints.audio.deviceId = { exact: deviceId };
                }
                // Don't use auto-detected device in fallback - it might be causing the issue
                
                try {
                    this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
                } catch (minimalError) {
                    this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                }
            }
            
            await this.enumerateDevices();
            
            if (this.currentDevice && !deviceId && !this.userPreferredDeviceId) {
                const audioTrack = this.mediaStream.getAudioTracks()[0];
                const trackSettings = audioTrack ? audioTrack.getSettings() : null;
                
                if (trackSettings && trackSettings.deviceId !== this.currentDevice.deviceId) {
                    this.mediaStream.getTracks().forEach(track => track.stop());
                    
                    const correctConstraints = { ...this.idealConstraints };
                    correctConstraints.audio.deviceId = { exact: this.currentDevice.deviceId };
                    
                    this.mediaStream = await navigator.mediaDevices.getUserMedia(correctConstraints);
                }
            }
            
            const audioTrack = this.mediaStream.getAudioTracks()[0];
            if (audioTrack) {
                const trackSettings = audioTrack.getSettings();
                
                if (trackSettings.sampleRate && trackSettings.sampleRate !== this.audioContext.sampleRate) {
                    await this.audioContext.close();
                    
                    const AudioContext = window.AudioContext || window.webkitAudioContext;
                    this.audioContext = new AudioContext({
                        sampleRate: trackSettings.sampleRate,
                        latencyHint: 'interactive'
                    });
                }
            }
            
            this.source = this.audioContext.createMediaStreamSource(this.mediaStream);
            this.analyser = this.audioContext.createAnalyser();
            
            this.analyser.fftSize = 4096;
            this.analyser.smoothingTimeConstant = 0.0;
            this.analyser.minDecibels = -90;
            this.analyser.maxDecibels = -10;

            this.source.connect(this.analyser);

            // Attempt to set up AudioWorklet-based pitch detection
            await this.setupPitchWorklet();

            this.isListening = true;
            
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

        this.disposeWorklet();

        this.isListening = false;
    }

    async changeDevice(deviceId) {
        const wasListening = this.isListening;
        
        if (wasListening) {
            this.stop();
        }

        const success = await this.requestAudioAccess(deviceId);
        
        if (success) {
            const selectedDevice = this.availableDevices.find(d => d.deviceId === deviceId);
            this.currentDevice = selectedDevice;
            this.userPreferredDeviceId = deviceId;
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
                
                if (trackLabel && trackLabel.trim() !== '') {
                    const activeDevice = {
                        label: trackLabel,
                        deviceId: trackSettings.deviceId || 'unknown'
                    };
                    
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
        
        return this.currentDevice;
    }

    getAvailableDevices() {
        return this.availableDevices;
    }

    isActive() {
        return this.isListening;
    }

    isWorkletActive() {
        return !!this.pitchNode;
    }

    onPitch(callback) {
        if (this.pitchNode && this.pitchNode.port) {
            this.pitchNode.port.onmessage = (event) => {
                if (typeof callback === 'function') callback(event.data);
            };
            return true;
        }
        return false;
    }
}
