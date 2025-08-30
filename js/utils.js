const Utils = {
    frequencyToMidi: function(frequency) {
        return 69 + 12 * Math.log2(frequency / 440);
    },

    midiToFrequency: function(midiNote) {
        return 440 * Math.pow(2, (midiNote - 69) / 12);
    },

    frequencyToCents: function(frequency, targetFrequency) {
        return 1200 * Math.log2(frequency / targetFrequency);
    },

    centsToFrequency: function(cents, baseFrequency) {
        return baseFrequency * Math.pow(2, cents / 1200);
    },

    midiToNoteName: function(midiNote) {
        const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const octave = Math.floor(midiNote / 12) - 1;
        const noteIndex = Math.floor(midiNote) % 12;
        return notes[noteIndex] + octave;
    },

    noteNameToMidi: function(noteName) {
        const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        
        const match = noteName.match(/([A-G]#?)(\d+)/);
        if (!match) return -1;
        
        const note = match[1];
        const octave = parseInt(match[2]);
        
        const noteIndex = notes.indexOf(note);
        if (noteIndex === -1) return -1;
        
        return (octave + 1) * 12 + noteIndex;
    },

    formatFrequency: function(frequency, decimals = 2) {
        if (frequency <= 0) return '0.00';
        return frequency.toFixed(decimals);
    },

    formatCents: function(cents, showSign = true) {
        if (!cents) return '0';
        const formatted = Math.round(cents).toString();
        if (showSign && cents > 0) {
            return '+' + formatted;
        }
        return formatted;
    },

    clamp: function(value, min, max) {
        return Math.min(Math.max(value, min), max);
    },

    lerp: function(start, end, factor) {
        return start + (end - start) * factor;
    },

    map: function(value, inMin, inMax, outMin, outMax) {
        return (value - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
    },

    detectString: function(frequency, tuning) {
        let closestString = -1;
        let minCentsDiff = Infinity;
        
        tuning.strings.forEach((string, index) => {
            const targetFreq = string.frequency;
            const cents = Utils.frequencyToCents(frequency, targetFreq);
            
            if (Math.abs(cents) < 100 && Math.abs(cents) < Math.abs(minCentsDiff)) {
                minCentsDiff = cents;
                closestString = index;
            }
        });
        
        return {
            stringIndex: closestString,
            cents: minCentsDiff,
            isValid: closestString !== -1
        };
    },

    debounce: function(func, wait, immediate) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                timeout = null;
                if (!immediate) func.apply(this, args);
            };
            const callNow = immediate && !timeout;
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
            if (callNow) func.apply(this, args);
        };
    },

    throttle: function(func, limit) {
        let inThrottle;
        return function(...args) {
            if (!inThrottle) {
                func.apply(this, args);
                inThrottle = true;
                setTimeout(() => inThrottle = false, limit);
            }
        };
    },

    getColorForCents: function(cents, theme = 'light') {
        const absCents = Math.abs(cents);
        
        if (absCents <= 2) {
            return theme === 'dark' ? '#4ade80' : '#22c55e';
        } else if (absCents <= 5) {
            return theme === 'dark' ? '#fbbf24' : '#eab308';
        } else if (absCents <= 10) {
            return theme === 'dark' ? '#fb923c' : '#ea580c';
        } else {
            return theme === 'dark' ? '#ef4444' : '#dc2626';
        }
    },

    getTuningStatusText: function(cents, confidence) {
        if (confidence < 0.3) {
            return 'No signal detected';
        }
        
        const absCents = Math.abs(cents);
        
        if (absCents <= 0.5) {
            return '✓ Perfect tune!';
        } else if (absCents <= 2) {
            return '✓ In tune';
        } else if (absCents <= 5) {
            return cents > 0 ? 'Slightly sharp' : 'Slightly flat';
        } else if (absCents <= 10) {
            return cents > 0 ? 'Sharp' : 'Flat';
        } else {
            return cents > 0 ? 'Very sharp' : 'Very flat';
        }
    },

    validateFrequency: function(frequency) {
        return frequency > 0 && frequency < 20000 && !isNaN(frequency) && isFinite(frequency);
    },

    calculateRMS: function(buffer) {
        let sumSquares = 0;
        for (let i = 0; i < buffer.length; i++) {
            sumSquares += buffer[i] * buffer[i];
        }
        return Math.sqrt(sumSquares / buffer.length);
    },

    calculatePeakLevel: function(buffer) {
        let peak = 0;
        for (let i = 0; i < buffer.length; i++) {
            const abs = Math.abs(buffer[i]);
            if (abs > peak) peak = abs;
        }
        return peak;
    },

    formatNoteName: function(note, octave) {
        if (!note) return '--';
        return octave !== undefined ? `${note}${octave}` : note;
    },

    isValidNote: function(note) {
        if (!note) return false;
        const validNotes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        return validNotes.includes(note);
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = Utils;
}