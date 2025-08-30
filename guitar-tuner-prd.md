# Guitar Tuner Web App - Product Requirements Document

## 1. Project Overview

### 1.1 Purpose
Build a browser-based guitar tuner application that processes audio input from an electric guitar via a Focusrite Clarett+ 2 Pre digital interface, providing real-time visual feedback for accurate tuning.

### 1.2 Target User
- Primary: Hobbyist guitar player/developer
- Use case: Desktop recording environment
- Technical level: Comfortable with web technologies

### 1.3 Platform
- Web-based application using vanilla JavaScript, HTML5, and CSS3
- No frameworks or build tools required
- Primary browser: Firefox (latest version)
- Desktop-only optimization

## 2. Functional Requirements

### 2.1 Core Features

#### 2.1.1 Audio Input
- Access audio input via Web Audio API and getUserMedia()
- Automatically detect and use the Focusrite Clarett+ 2 Pre interface
- Provide fallback to default system audio input if interface not detected
- Display current audio input device name

#### 2.1.2 Pitch Detection
- Implement autocorrelation algorithm for accurate pitch detection
- Process audio in real-time with acceptable latency (< 100ms total)
- Detection range: 73.42 Hz (D2) to 349.23 Hz (F4) to cover all standard guitar strings with headroom
- Update rate: 15 times per second minimum

#### 2.1.3 String Auto-Detection
- Automatically identify which string is being played based on frequency
- Support standard tuning detection by default
- Adapt detection ranges based on selected alternate tuning

#### 2.1.4 Visual Display

**Primary Elements:**
- Analog-style needle meter showing cents deviation (-50 to +50 cents)
- Current note name display (e.g., "E2", "A2", "D3")
- Detected frequency in Hz (e.g., "82.41 Hz")
- Target frequency in Hz for reference

**Visual Indicators:**
- Color-coded feedback:
  - Green: In tune (within ±2 cents)
  - Yellow/Amber: Close (±2 to ±5 cents)
  - Red: Out of tune (beyond ±5 cents)
- Special "perfectly tuned" indicator (LED-style or checkmark) when within ±0.5 cents

**Layout:**
- Centered, minimalist design
- Clear hierarchy: Note name (largest), needle meter (prominent), frequency (supporting)

### 2.2 Tuning Management

#### 2.2.1 Tuning Selection
- Dropdown menu for tuning selection
- Default: Standard tuning (EADGBE)
- Framework for easily adding custom tunings via configuration object

#### 2.2.2 Tuning Definition Structure
```javascript
{
  name: "Standard",
  strings: [
    { note: "E2", frequency: 82.41 },
    { note: "A2", frequency: 110.00 },
    { note: "D3", frequency: 146.83 },
    { note: "G3", frequency: 196.00 },
    { note: "B3", frequency: 246.94 },
    { note: "E4", frequency: 329.63 }
  ]
}
```

### 2.3 User Preferences

#### 2.3.1 Persistence
- Remember last selected tuning using localStorage
- Remember theme preference (light/dark mode)
- Remember audio input device if multiple available

#### 2.3.2 Theme Support
- Light mode (default)
- Dark mode
- Toggle switch in UI
- System preference detection via prefers-color-scheme

## 3. Technical Requirements

### 3.1 Audio Processing
- Sample rate: 44.1 kHz or 48 kHz (auto-detect from interface)
- Buffer size: 4096 samples for optimal frequency resolution
- FFT size: 2048 for analyzer node (for visual feedback only)
- Autocorrelation window: 2048 samples

### 3.2 Performance
- Pitch detection latency: < 100ms
- UI update rate: 60 fps for needle animation
- CPU usage: < 20% on modern desktop processors

### 3.3 Browser APIs Required
- MediaDevices.getUserMedia()
- Web Audio API (AudioContext, AnalyserNode)
- Canvas API for needle meter
- localStorage for preferences
- requestAnimationFrame for smooth animations

### 3.4 Browser Compatibility
- Primary: Firefox (latest)
- Secondary: Chrome/Chromium (latest)
- Fallback: Safari, Edge (with degraded features noted)

## 4. Non-Functional Requirements

### 4.1 Code Organization
```
/
├── index.html           # Main HTML structure
├── styles.css          # All styling, including theme variables
├── js/
│   ├── app.js          # Main application controller
│   ├── audio-input.js  # Audio interface management
│   ├── pitch-detector.js # Autocorrelation implementation
│   ├── tuner-display.js # Canvas rendering and UI updates
│   ├── tunings.js      # Tuning definitions and management
│   ├── preferences.js  # localStorage management
│   └── utils.js        # Helper functions (frequency/note conversion)
```

### 4.2 Code Quality
- Vanilla JavaScript (ES6+)
- No external dependencies
- Well-commented code for learning purposes
- Modular structure with clear separation of concerns

### 4.3 UI/UX Principles
- Minimal, distraction-free interface
- High contrast for visibility
- Smooth animations (no jarring movements)
- Clear visual hierarchy
- Immediate visual feedback

## 5. Future Considerations (Out of Scope for V1)
- Mobile responsive design
- PWA capabilities
- Polyphonic tuning
- Frequency spectrum visualization
- Tuning history/stability indicator
- Calibration adjustment (A4 = 440 Hz ± adjustment)
- MIDI output

## 6. Success Criteria
- Accurately detects pitch within ±1 cent
- Visual feedback updates smoothly without flicker
- Works reliably with Focusrite Clarett+ 2 Pre interface
- Clean, professional appearance suitable for recording environment
- Maintains accuracy across all six strings in various tunings

## 7. Development Phases

### Phase 1: Core Audio Pipeline
- Audio input acquisition
- Basic pitch detection
- Console logging of detected frequencies

### Phase 2: Visual Interface
- HTML structure
- Canvas-based needle meter
- Basic styling

### Phase 3: Tuning Logic
- Note detection from frequency
- Cents calculation
- Auto string detection

### Phase 4: Polish
- Theme support
- Preferences persistence
- Animation smoothing
- Final styling

## 8. Testing Requirements
- Test with actual electric guitar and Focusrite interface
- Verify accuracy using reference tone generator
- Test all six strings in multiple tunings
- Verify persistence across browser sessions
- Performance testing for sustained notes