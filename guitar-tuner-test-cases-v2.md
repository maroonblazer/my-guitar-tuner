# Guitar Tuner - Test Cases Document

## 1. Unit Tests

### 1.1 Frequency to Note Conversion

#### Test Case 1.1.1: Standard Tuning Notes
```javascript
// Test: Exact frequencies should return 0 cents deviation
testCases = [
  { input: 82.407, expected: { note: 'E', octave: 2, cents: 0 } },
  { input: 110.000, expected: { note: 'A', octave: 2, cents: 0 } },
  { input: 146.832, expected: { note: 'D', octave: 3, cents: 0 } },
  { input: 195.998, expected: { note: 'G', octave: 3, cents: 0 } },
  { input: 246.942, expected: { note: 'B', octave: 3, cents: 0 } },
  { input: 329.628, expected: { note: 'E', octave: 4, cents: 0 } }
];
```

#### Test Case 1.1.2: Sharp Notes (5 cents high)
```javascript
testCases = [
  { input: 82.763, expected: { note: 'E', octave: 2, cents: 5 } },
  { input: 110.475, expected: { note: 'A', octave: 2, cents: 5 } },
  { input: 147.500, expected: { note: 'D', octave: 3, cents: 5 } }
];
```

#### Test Case 1.1.3: Flat Notes (5 cents low)
```javascript
testCases = [
  { input: 82.053, expected: { note: 'E', octave: 2, cents: -5 } },
  { input: 109.527, expected: { note: 'A', octave: 2, cents: -5 } },
  { input: 146.167, expected: { note: 'D', octave: 3, cents: -5 } }
];
```

#### Test Case 1.1.4: Edge Cases
```javascript
testCases = [
  { input: 73.416, expected: { note: 'D', octave: 2, cents: 0 } }, // Lowest supported
  { input: 349.228, expected: { note: 'F', octave: 4, cents: 0 } }, // Highest supported
  { input: 440.000, expected: { note: 'A', octave: 4, cents: 0 } }, // A440 reference
];
```

### 1.2 String Detection

#### Test Case 1.2.1: Standard Tuning String Detection
```javascript
const standardTuning = TUNINGS.standard;
testCases = [
  { frequency: 82.407, expectedString: 0 },  // E string
  { frequency: 110.000, expectedString: 1 }, // A string
  { frequency: 146.832, expectedString: 2 }, // D string
  { frequency: 195.998, expectedString: 3 }, // G string
  { frequency: 246.942, expectedString: 4 }, // B string
  { frequency: 329.628, expectedString: 5 }  // E string (high)
];
```

#### Test Case 1.2.2: Between Strings (Should detect closest)
```javascript
testCases = [
  { frequency: 95.0, expectedString: 0 },   // Closer to E than A
  { frequency: 125.0, expectedString: 1 },  // Closer to A than D
  { frequency: 170.0, expectedString: 2 },  // Closer to D than G
];
```

### 1.3 Autocorrelation Algorithm

#### Test Case 1.3.1: Pure Sine Waves
```javascript
function generateSineWave(frequency, sampleRate, duration) {
  const samples = sampleRate * duration;
  const buffer = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    buffer[i] = Math.sin(2 * Math.PI * frequency * i / sampleRate);
  }
  return buffer;
}

testCases = [
  { sineFreq: 82.407, tolerance: 0.1 },
  { sineFreq: 110.000, tolerance: 0.1 },
  { sineFreq: 440.000, tolerance: 0.1 }
];
```

#### Test Case 1.3.2: Complex Waveforms (with harmonics)
```javascript
function generateGuitarLikeWave(fundamental, sampleRate, duration) {
  const samples = sampleRate * duration;
  const buffer = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    // Fundamental + harmonics to simulate guitar tone
    buffer[i] = Math.sin(2 * Math.PI * fundamental * i / sampleRate) * 1.0 +
                Math.sin(2 * Math.PI * fundamental * 2 * i / sampleRate) * 0.5 +
                Math.sin(2 * Math.PI * fundamental * 3 * i / sampleRate) * 0.3;
  }
  return buffer;
}
```

## 2. Integration Tests

### 2.1 Audio Input Tests

#### Test Case 2.1.1: Device Selection
```
Steps:
1. Open application
2. Check if Focusrite Clarett+ 2 Pre is detected
3. Verify it's selected as default input
4. Fall back to system default if not available

Expected:
- Device name displayed correctly
- Audio stream established without errors
```

#### Test Case 2.1.2: Permission Handling
```
Steps:
1. Clear browser permissions
2. Open application
3. Trigger audio request
4. Deny permission

Expected:
- Error message: "Microphone access denied"
- Graceful degradation
- Re-request button available
```

### 2.2 UI Response Tests

#### Test Case 2.2.1: Needle Animation Smoothness
```
Input: Frequency sweep from 80Hz to 85Hz over 2 seconds
Expected:
- Needle moves smoothly without jumps
- No flicker or tearing
- Maintains 60fps
```

#### Test Case 2.2.2: Color Transitions
```
Test frequencies and expected colors:
- 82.407 Hz (E2, perfect): Green
- 82.763 Hz (E2, +5 cents): Yellow/Amber
- 83.476 Hz (E2, +15 cents): Red
- 81.703 Hz (E2, -15 cents): Red
```

### 2.3 Theme Switching

#### Test Case 2.3.1: Light to Dark Mode
```
Steps:
1. Start in light mode
2. Click theme toggle
3. Verify all elements update

Expected:
- Background changes to dark
- Text changes to light
- Needle meter remains visible
- No flash of unstyled content
```

## 3. Performance Tests

### 3.1 Latency Measurements

#### Test Case 3.1.1: Input to Display Latency
```javascript
function measureLatency() {
  const testTone = generateSineWave(110, 44100, 0.1);
  const startTime = performance.now();
  
  // Process through pipeline
  processAudioBuffer(testTone);
  
  const endTime = performance.now();
  const latency = endTime - startTime;
  
  assert(latency < 100, `Latency ${latency}ms exceeds 100ms limit`);
}
```

### 3.2 CPU Usage

#### Test Case 3.2.1: Sustained Note Processing
```
Test: Play continuous E2 note for 60 seconds
Monitor:
- CPU usage (should stay < 20%)
- Memory usage (should not increase)
- Frame rate (should maintain 60fps)
```

### 3.3 Memory Leaks

#### Test Case 3.3.1: Long Session Test
```
Steps:
1. Run tuner for 30 minutes
2. Switch tunings 50 times
3. Toggle theme 50 times
4. Monitor memory usage

Expected:
- Memory usage stable (±10MB)
- No growing heap size
- No detached DOM nodes
```

## 4. Browser Compatibility Tests

### 4.1 Firefox Tests

#### Test Case 4.1.1: Core Functionality
```
Browser: Firefox (latest)
Test all core features:
✓ Audio input access
✓ Pitch detection accuracy
✓ Canvas rendering
✓ localStorage persistence
✓ Theme switching
```

### 4.2 Chrome Tests

#### Test Case 4.2.1: Core Functionality
```
Browser: Chrome (latest)
Test all core features:
✓ Audio input access
✓ Pitch detection accuracy
✓ Canvas rendering
✓ localStorage persistence
✓ Theme switching
```

### 4.3 Safari Tests

#### Test Case 4.3.1: Fallback Behavior
```
Browser: Safari (latest)
Expected potential issues:
- May need webkit prefixes
- getUserMedia may require https
- AudioWorklet may not be available
```

## 5. Edge Cases and Error Conditions

### 5.1 No Audio Input

#### Test Case 5.1.1: Silent Input
```
Condition: No audio signal for 5 seconds
Expected:
- Display "No signal" message
- Needle returns to center
- No errors thrown
```

### 5.2 Extremely Loud Input

#### Test Case 5.2.1: Clipping Prevention
```
Input: Maximum amplitude signal
Expected:
- Audio normalized correctly
- No distortion in pitch detection
- Accurate frequency detection maintained
```

### 5.3 Multiple Simultaneous Notes

#### Test Case 5.3.1: Chord Strumming
```
Input: Strum all 6 strings
Expected:
- Attempts to detect lowest/loudest frequency
- Doesn't crash
- Shows low confidence indicator
```

## 6. Accessibility Tests

### 6.1 Keyboard Navigation

#### Test Case 6.1.1: Tab Order
```
Expected tab order:
1. Tuning dropdown
2. Theme toggle
3. Audio input selector (if multiple)
```

### 6.2 Screen Reader Compatibility

#### Test Case 6.2.1: ARIA Labels
```
Elements to verify:
- Needle meter has aria-label with current cents
- Note display has aria-live region
- Buttons have descriptive labels
```

## 7. Regression Tests

### 7.1 After Each Code Change
```
Quick smoke test checklist:
□ E string (82.407 Hz) detected correctly
□ A string (110.000 Hz) detected correctly
□ Needle moves smoothly
□ Colors change appropriately
□ Theme persists after refresh
□ Selected tuning persists after refresh
```

## 8. Acceptance Criteria Validation

### 8.1 Recording-Quality Precision
```
Test: Professional tuning accuracy
- Test with reference tone generator
- Verify ±2 cents precision for "in tune"
- Verify ±0.5 cents for "perfect" indicator
- Compare against hardware tuner (Boss TU-3 or similar)
```

### 8.2 Real-World Guitar Test
```
Equipment: Electric guitar + Focusrite interface
Test each string:
1. Tune to perfect pitch using hardware tuner
2. Verify web app shows "in tune" (green)
3. Detune by 3 cents
4. Verify web app shows "out of tune" (yellow/red)
5. Fine-tune using web app
6. Verify matches hardware tuner
```

## 9. Test Data Files

### 9.1 Audio Test Files (WAV format)
```
test-audio/
├── sine-82.407hz.wav    # Pure E2
├── sine-110.000hz.wav   # Pure A2
├── sine-440.000hz.wav   # Pure A4
├── guitar-e2-clean.wav  # Real guitar E string
├── guitar-e2-sharp.wav  # Real guitar E string +5 cents
├── guitar-e2-flat.wav   # Real guitar E string -5 cents
├── guitar-chord.wav     # Multiple strings played
└── noise.wav           # Background noise sample