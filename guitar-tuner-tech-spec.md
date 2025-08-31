# Guitar Tuner - Technical Specification Document

## 1. Audio Processing Pipeline

### 1.1 Audio Input Chain
```
Focusrite Interface → getUserMedia() → MediaStream → AudioContext → AnalyserNode → ScriptProcessor/AudioWorklet → Autocorrelation → Pitch Detection
```

### 1.2 getUserMedia Configuration
```javascript
const constraints = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    latency: 0.01,
    sampleRate: 44100,
    channelCount: 1
  }
};
```

### 1.3 AudioContext Setup
```javascript
const audioContext = new (window.AudioContext || window.webkitAudioContext)({
  sampleRate: 44100,
  latencyHint: 'interactive'
});
```

## 2. Autocorrelation Algorithm

### 2.1 Algorithm Overview
Autocorrelation is preferred over FFT peak detection because:
- More accurate for musical pitches with strong harmonics
- Better handling of low frequencies (82.41 Hz for low E string)
- Less susceptible to overtone interference

### 2.2 Implementation Details

#### Step 1: Normalize Audio Signal
```javascript
function normalizeAudioBuffer(buffer) {
  let max = 0;
  for (let i = 0; i < buffer.length; i++) {
    const abs = Math.abs(buffer[i]);
    if (abs > max) max = abs;
  }
  if (max > 0.01) {
    for (let i = 0; i < buffer.length; i++) {
      buffer[i] /= max;
    }
  }
  return buffer;
}
```

#### Step 2: Apply Window Function
```javascript
function applyHannWindow(buffer) {
  for (let i = 0; i < buffer.length; i++) {
    buffer[i] *= 0.5 * (1 - Math.cos(2 * Math.PI * i / (buffer.length - 1)));
  }
  return buffer;
}
```

#### Step 3: Autocorrelation Function
```javascript
function autocorrelate(buffer, sampleRate) {
  const minPeriod = Math.floor(sampleRate / 400); // 400 Hz max
  const maxPeriod = Math.floor(sampleRate / 70);  // 70 Hz min
  
  let maxCorrelation = 0;
  let bestOffset = -1;
  
  for (let offset = minPeriod; offset < maxPeriod; offset++) {
    let correlation = 0;
    
    for (let i = 0; i < buffer.length - offset; i++) {
      correlation += buffer[i] * buffer[i + offset];
    }
    
    correlation /= buffer.length - offset;
    
    if (correlation > maxCorrelation) {
      maxCorrelation = correlation;
      bestOffset = offset;
    }
  }
  
  if (bestOffset === -1 || maxCorrelation < 0.3) {
    return -1; // No clear pitch detected
  }
  
  // Refine using parabolic interpolation
  const y1 = autocorrelateAtOffset(buffer, bestOffset - 1);
  const y2 = autocorrelateAtOffset(buffer, bestOffset);
  const y3 = autocorrelateAtOffset(buffer, bestOffset + 1);
  
  const x0 = (y3 - y1) / (2 * (2 * y2 - y1 - y3));
  const refinedOffset = bestOffset + x0;
  
  return sampleRate / refinedOffset;
}
```

### 2.3 Buffer Management
- Input buffer size: 4096 samples
- Processing buffer: 2048 samples (for autocorrelation)
- Overlap: 50% for smooth updates
- Ring buffer implementation for continuous processing

## 3. Frequency to Note Conversion

### 3.1 Note Detection Algorithm
```javascript
const A4_FREQUENCY = 440;
const SEMITONE_RATIO = Math.pow(2, 1/12);

function frequencyToNote(frequency) {
  // Calculate semitones from A4
  const semitonesFromA4 = 12 * Math.log2(frequency / A4_FREQUENCY);
  const roundedSemitones = Math.round(semitonesFromA4);
  
  // Calculate cents deviation
  const cents = (semitonesFromA4 - roundedSemitones) * 100;
  
  // Get note name
  const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const noteIndex = (roundedSemitones + 9 + 48) % 12; // +48 to ensure positive
  const octave = Math.floor((roundedSemitones + 9 + 48) / 12) - 1;
  
  return {
    note: noteNames[noteIndex],
    octave: octave,
    frequency: A4_FREQUENCY * Math.pow(SEMITONE_RATIO, roundedSemitones),
    cents: cents
  };
}
```

### 3.2 String Detection Logic
```javascript
function detectString(frequency, tuning) {
  let closestString = -1;
  let minCentsDiff = Infinity;
  
  tuning.strings.forEach((string, index) => {
    const targetFreq = string.frequency;
    const cents = 1200 * Math.log2(frequency / targetFreq);
    
    // Within ±100 cents (one semitone) of target
    if (Math.abs(cents) < 100 && Math.abs(cents) < Math.abs(minCentsDiff)) {
      minCentsDiff = cents;
      closestString = index;
    }
  });
  
  return {
    stringIndex: closestString,
    cents: minCentsDiff
  };
}
```

## 4. Canvas Rendering Specifications

### 4.1 Needle Meter Implementation
```javascript
class NeedleMeter {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;
    this.centerX = this.width / 2;
    this.centerY = this.height * 0.75;
    this.radius = Math.min(this.width, this.height) * 0.4;
    this.currentAngle = 0;
    this.targetAngle = 0;
  }
  
  update(cents) {
    // Map -50 to +50 cents to -45° to +45°
    this.targetAngle = (cents / 50) * (Math.PI / 4);
    
    // Smooth animation with easing
    const diff = this.targetAngle - this.currentAngle;
    this.currentAngle += diff * 0.15; // Easing factor
  }
  
  render() {
    // Clear canvas
    this.ctx.clearRect(0, 0, this.width, this.height);
    
    // Draw scale arc
    this.drawScale();
    
    // Draw needle
    this.drawNeedle();
    
    // Draw center pivot
    this.drawPivot();
  }
}
```

### 4.2 Animation Loop
```javascript
function animate() {
  needleMeter.update(currentCents);
  needleMeter.render();
  requestAnimationFrame(animate);
}
```

## 5. Performance Optimizations

### 5.1 Web Audio Optimizations
- Use AudioWorklet instead of ScriptProcessor when available
- Process audio in separate thread to prevent UI blocking
- Implement silence detection to reduce processing load

### 5.2 Rendering Optimizations
- Use requestAnimationFrame for smooth 60fps updates
- Implement dirty flag to avoid unnecessary redraws
- Use CSS transforms for UI elements instead of canvas where possible

### 5.3 Memory Management
- Reuse typed arrays instead of creating new ones
- Implement object pooling for frequently created objects
- Clear references to prevent memory leaks

## 6. Data Structures

### 6.1 Tuning Configuration
```javascript
const TUNINGS = {
  standard: {
    name: "Standard",
    strings: [
      { note: "E", octave: 2, frequency: 82.407 },
      { note: "A", octave: 2, frequency: 110.000 },
      { note: "D", octave: 3, frequency: 146.832 },
      { note: "G", octave: 3, frequency: 195.998 },
      { note: "B", octave: 3, frequency: 246.942 },
      { note: "E", octave: 4, frequency: 329.628 }
    ]
  }
};
```

### 6.2 Application State
```javascript
const appState = {
  audioContext: null,
  analyserNode: null,
  currentFrequency: 0,
  currentNote: null,
  currentCents: 0,
  detectedString: -1,
  selectedTuning: 'standard',
  theme: 'light',
  inputDevice: null,
  isListening: false,
  confidenceLevel: 0
};
```

## 7. Error Handling

### 7.1 Audio Permission Errors
```javascript
async function requestAudioAccess() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    return stream;
  } catch (error) {
    if (error.name === 'NotAllowedError') {
      showError('Microphone access denied. Please allow access to use the tuner.');
    } else if (error.name === 'NotFoundError') {
      showError('No audio input device found.');
    } else {
      showError(`Audio error: ${error.message}`);
    }
    return null;
  }
}
```

### 7.2 Pitch Detection Confidence
- Implement confidence scoring based on autocorrelation strength
- Only update display when confidence > 0.8
- Show "No signal" indicator when confidence is too low

## 8. Browser-Specific Considerations

### 8.1 Firefox Optimizations
- Use mozGetUserMedia fallback if needed
- Handle Firefox's stricter autoplay policies
- Test with Firefox's Web Audio debugging tools

### 8.2 Cross-Browser Compatibility
```javascript
const AudioContext = window.AudioContext || window.webkitAudioContext;
const getUserMedia = navigator.mediaDevices.getUserMedia ||
                     navigator.mediaDevices.webkitGetUserMedia ||
                     navigator.mediaDevices.mozGetUserMedia;
```

## 9. Testing Specifications

### 9.1 Frequency Accuracy Tests
Test with pure sine waves at exact frequencies:
- E2: 82.407 Hz (±0.1 Hz tolerance)
- A2: 110.000 Hz (±0.1 Hz tolerance)
- D3: 146.832 Hz (±0.1 Hz tolerance)
- G3: 195.998 Hz (±0.1 Hz tolerance)
- B3: 246.942 Hz (±0.1 Hz tolerance)
- E4: 329.628 Hz (±0.1 Hz tolerance)

### 9.2 Latency Measurements
- Measure time from audio input to visual update
- Target: < 100ms total latency
- Use performance.now() for precise timing

### 9.3 CPU Usage Monitoring
```javascript
function measurePerformance() {
  const startTime = performance.now();
  // Process audio frame
  const endTime = performance.now();
  const processingTime = endTime - startTime;
  
  // Should be < 5ms for 60fps target
  if (processingTime > 5) {
    console.warn(`Slow frame: ${processingTime}ms`);
  }
}
```