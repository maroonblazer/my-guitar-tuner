# Guitar Tuner - Web Audio API Reference Sheet

## 1. Media Devices API

### getUserMedia()
```javascript
// Request audio access
const stream = await navigator.mediaDevices.getUserMedia({
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    latency: 0.01,
    sampleRate: 44100,
    channelCount: 1
  }
});
```

### enumerateDevices()
```javascript
// List available audio inputs
const devices = await navigator.mediaDevices.enumerateDevices();
const audioInputs = devices.filter(device => device.kind === 'audioinput');

audioInputs.forEach(device => {
  console.log(`${device.label}: ${device.deviceId}`);
});
```

### Selecting Specific Device
```javascript
const constraints = {
  audio: {
    deviceId: { exact: selectedDeviceId }
  }
};
const stream = await navigator.mediaDevices.getUserMedia(constraints);
```

## 2. Web Audio API Core

### AudioContext
```javascript
// Create audio context
const audioContext = new (window.AudioContext || window.webkitAudioContext)({
  sampleRate: 44100,
  latencyHint: 'interactive'
});

// Important properties
audioContext.sampleRate        // Sample rate in Hz
audioContext.currentTime       // Current time in seconds
audioContext.state             // 'suspended', 'running', 'closed'
audioContext.baseLatency       // Processing latency in seconds

// Important methods
audioContext.resume()          // Resume processing
audioContext.suspend()         // Pause processing
audioContext.close()           // Release resources
```

### MediaStreamSource
```javascript
// Connect getUserMedia stream to AudioContext
const source = audioContext.createMediaStreamSource(stream);
```

## 3. Audio Processing Nodes

### AnalyserNode
```javascript
// Create and configure analyser
const analyser = audioContext.createAnalyser();
analyser.fftSize = 2048;                    // FFT size (power of 2)
analyser.smoothingTimeConstant = 0.8;       // Smoothing (0-1)
analyser.minDecibels = -90;                 // Min power value
analyser.maxDecibels = -10;                 // Max power value

// Properties
analyser.frequencyBinCount                   // fftSize / 2

// Get frequency data
const frequencyData = new Uint8Array(analyser.frequencyBinCount);
analyser.getByteFrequencyData(frequencyData);

// Get time domain data (for autocorrelation)
const timeData = new Float32Array(analyser.fftSize);
analyser.getFloatTimeDomainData(timeData);

// Connect nodes
source.connect(analyser);
```

### ScriptProcessorNode (Deprecated but still works)
```javascript
// Create processor for custom audio processing
const scriptNode = audioContext.createScriptProcessor(
  4096,     // Buffer size (256, 512, 1024, 2048, 4096, 8192, 16384)
  1,        // Input channels
  1         // Output channels
);

scriptNode.onaudioprocess = function(audioProcessingEvent) {
  const inputBuffer = audioProcessingEvent.inputBuffer;
  const inputData = inputBuffer.getChannelData(0);
  
  // Process inputData array here
  const frequency = detectPitch(inputData);
};

// Connect nodes
source.connect(scriptNode);
scriptNode.connect(audioContext.destination); // Required even if not outputting
```

### AudioWorklet (Modern replacement for ScriptProcessor)
```javascript
// Register worklet module
await audioContext.audioWorklet.addModule('pitch-processor.js');

// Create worklet node
const pitchNode = new AudioWorkletNode(audioContext, 'pitch-processor');

// Handle messages from worklet
pitchNode.port.onmessage = (event) => {
  const frequency = event.data.frequency;
  updateDisplay(frequency);
};

// Connect nodes
source.connect(pitchNode);
```

#### pitch-processor.js (Worklet code)
```javascript
class PitchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 4096;
    this.buffer = new Float32Array(this.bufferSize);
    this.bufferIndex = 0;
  }
  
  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (input.length > 0) {
      const inputChannel = input[0];
      
      // Fill buffer
      for (let i = 0; i < inputChannel.length; i++) {
        this.buffer[this.bufferIndex++] = inputChannel[i];
        
        if (this.bufferIndex >= this.bufferSize) {
          // Process full buffer
          const frequency = this.detectPitch(this.buffer);
          this.port.postMessage({ frequency });
          this.bufferIndex = 0;
        }
      }
    }
    return true; // Keep processor alive
  }
  
  detectPitch(buffer) {
    // Autocorrelation implementation here
  }
}

registerProcessor('pitch-processor', PitchProcessor);
```

## 4. Canvas API for Visualization

### Basic Setup
```javascript
const canvas = document.getElementById('meter');
const ctx = canvas.getContext('2d');

// Set canvas size (for Retina displays)
const dpr = window.devicePixelRatio || 1;
canvas.width = canvas.clientWidth * dpr;
canvas.height = canvas.clientHeight * dpr;
ctx.scale(dpr, dpr);
```

### Drawing the Needle
```javascript
function drawNeedle(cents) {
  // Clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Calculate needle angle (-45° to +45°)
  const angle = (cents / 50) * (Math.PI / 4);
  
  // Save context state
  ctx.save();
  
  // Move to pivot point
  ctx.translate(centerX, centerY);
  
  // Rotate for needle position
  ctx.rotate(angle);
  
  // Draw needle
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -needleLength);
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 2;
  ctx.stroke();
  
  // Restore context state
  ctx.restore();
}
```

### Animation Loop
```javascript
let animationId;

function animate() {
  updateNeedle();
  drawNeedle(currentCents);
  animationId = requestAnimationFrame(animate);
}

// Start animation
animate();

// Stop animation
cancelAnimationFrame(animationId);
```

## 5. localStorage API

### Saving Preferences
```javascript
const preferences = {
  theme: 'dark',
  selectedTuning: 'standard',
  lastDevice: deviceId
};

// Save to localStorage
localStorage.setItem('tunerPreferences', JSON.stringify(preferences));
```

### Loading Preferences
```javascript
// Load from localStorage
const saved = localStorage.getItem('tunerPreferences');
const preferences = saved ? JSON.parse(saved) : defaultPreferences;

// Check if key exists
if (localStorage.getItem('tunerPreferences') !== null) {
  // Preferences exist
}

// Remove item
localStorage.removeItem('tunerPreferences');

// Clear all
localStorage.clear();
```

## 6. Useful Math Functions

### Frequency to Note Conversion
```javascript
// Frequency to MIDI note number
function frequencyToMidi(frequency) {
  return 69 + 12 * Math.log2(frequency / 440);
}

// MIDI note to frequency
function midiToFrequency(midiNote) {
  return 440 * Math.pow(2, (midiNote - 69) / 12);
}

// Frequency to cents from target
function frequencyToCents(frequency, targetFrequency) {
  return 1200 * Math.log2(frequency / targetFrequency);
}

// Note name from MIDI number
function midiToNoteName(midiNote) {
  const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const octave = Math.floor(midiNote / 12) - 1;
  const noteIndex = midiNote % 12;
  return notes[noteIndex] + octave;
}
```

## 7. Performance APIs

### Performance Monitoring
```javascript
// Measure processing time
const startTime = performance.now();
processAudioBuffer(buffer);
const endTime = performance.now();
console.log(`Processing took ${endTime - startTime}ms`);

// High-resolution timestamp
const timestamp = performance.now(); // Milliseconds with microsecond precision
```

### Memory Monitoring
```javascript
// Check if available (Chrome only)
if (performance.memory) {
  console.log({
    usedJSHeapSize: performance.memory.usedJSHeapSize,
    totalJSHeapSize: performance.memory.totalJSHeapSize,
    jsHeapSizeLimit: performance.memory.jsHeapSizeLimit
  });
}
```

## 8. Cross-Browser Compatibility

### Vendor Prefixes
```javascript
// AudioContext
const AudioContext = window.AudioContext || window.webkitAudioContext;

// getUserMedia (older browsers)
navigator.getUserMedia = navigator.getUserMedia ||
                        navigator.webkitGetUserMedia ||
                        navigator.mozGetUserMedia ||
                        navigator.msGetUserMedia;

// requestAnimationFrame
window.requestAnimationFrame = window.requestAnimationFrame ||
                               window.webkitRequestAnimationFrame ||
                               window.mozRequestAnimationFrame ||
                               window.msRequestAnimationFrame;
```

### Feature Detection
```javascript
// Check for Web Audio API support
if (typeof AudioContext === 'undefined') {
  alert('Web Audio API not supported');
}

// Check for getUserMedia support
if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
  alert('getUserMedia not supported');
}

// Check for AudioWorklet support
if (typeof AudioWorklet === 'undefined') {
  console.log('AudioWorklet not supported, falling back to ScriptProcessor');
}
```

## 9. Common Gotchas and Solutions

### Audio Context State
```javascript
// Chrome requires user interaction to start AudioContext
document.addEventListener('click', async () => {
  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }
});
```

### CORS and Security
```javascript
// getUserMedia requires HTTPS in production
// Exception: localhost is allowed for development

// Check if secure context
if (window.isSecureContext) {
  // Can use getUserMedia
} else {
  console.warn('Not a secure context, getUserMedia may fail');
}
```

### Buffer Size Considerations
```javascript
// Larger buffers = better frequency resolution but more latency
// Smaller buffers = lower latency but worse frequency resolution

// For 48kHz sample rate:
// 256 samples = 5.3ms latency, 187.5 Hz resolution
// 512 samples = 10.7ms latency, 93.75 Hz resolution
// 1024 samples = 21.3ms latency, 46.875 Hz resolution
// 2048 samples = 42.7ms latency, 23.4375 Hz resolution
// 4096 samples = 85.3ms latency, 11.71875 Hz resolution
```

## 10. Debugging Tools

### Web Audio Inspector (Chrome)
```javascript
// Enable in Chrome DevTools
// Settings → Experiments → WebAudio inspector

// Visualize audio graph
console.log(audioContext);
```

### Logging Audio Levels
```javascript
function logAudioLevels(analyser) {
  const dataArray = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(dataArray);
  
  let sumSquares = 0;
  for (let i = 0; i < dataArray.length; i++) {
    sumSquares += dataArray[i] * dataArray[i];
  }
  const rms = Math.sqrt(sumSquares / dataArray.length);
  const db = 20 * Math.log10(rms);
  
  console.log(`RMS: ${rms.toFixed(4)}, dB: ${db.toFixed(1)}`);
}
```