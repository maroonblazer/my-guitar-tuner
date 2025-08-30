const Tunings = {
    standard: {
        name: "Standard",
        strings: [
            { note: "E", octave: 2, frequency: 82.407 },   // Low E
            { note: "A", octave: 2, frequency: 110.000 },  // A
            { note: "D", octave: 3, frequency: 146.832 },  // D
            { note: "G", octave: 3, frequency: 195.998 },  // G
            { note: "B", octave: 3, frequency: 246.942 },  // B
            { note: "E", octave: 4, frequency: 329.628 }   // High E
        ]
    },

    dropD: {
        name: "Drop D",
        strings: [
            { note: "D", octave: 2, frequency: 73.416 },
            { note: "A", octave: 2, frequency: 110.000 },
            { note: "D", octave: 3, frequency: 146.832 },
            { note: "G", octave: 3, frequency: 195.998 },
            { note: "B", octave: 3, frequency: 246.942 },
            { note: "E", octave: 4, frequency: 329.628 }
        ]
    },

    halfStepDown: {
        name: "Half Step Down (Eb)",
        strings: [
            { note: "D#", octave: 2, frequency: 77.782 },
            { note: "G#", octave: 2, frequency: 103.826 },
            { note: "C#", octave: 3, frequency: 138.591 },
            { note: "F#", octave: 3, frequency: 184.997 },
            { note: "A#", octave: 3, frequency: 233.082 },
            { note: "D#", octave: 4, frequency: 311.127 }
        ]
    },

    fullStepDown: {
        name: "Full Step Down (D)",
        strings: [
            { note: "D", octave: 2, frequency: 73.416 },
            { note: "G", octave: 2, frequency: 97.999 },
            { note: "C", octave: 3, frequency: 130.813 },
            { note: "F", octave: 3, frequency: 174.614 },
            { note: "A", octave: 3, frequency: 220.000 },
            { note: "D", octave: 4, frequency: 293.665 }
        ]
    },

    openG: {
        name: "Open G",
        strings: [
            { note: "D", octave: 2, frequency: 73.416 },
            { note: "G", octave: 2, frequency: 97.999 },
            { note: "D", octave: 3, frequency: 146.832 },
            { note: "G", octave: 3, frequency: 195.998 },
            { note: "B", octave: 3, frequency: 246.942 },
            { note: "D", octave: 4, frequency: 293.665 }
        ]
    },

    getCurrentTuning: function() {
        const savedTuning = localStorage.getItem('selectedTuning');
        return savedTuning || 'standard';
    },

    setCurrentTuning: function(tuningKey) {
        if (this[tuningKey]) {
            localStorage.setItem('selectedTuning', tuningKey);
            return true;
        }
        return false;
    },

    getTuning: function(tuningKey) {
        return this[tuningKey] || this.standard;
    },

    getAllTunings: function() {
        const tunings = {};
        Object.keys(this).forEach(key => {
            if (typeof this[key] === 'object' && this[key].name && this[key].strings) {
                tunings[key] = this[key];
            }
        });
        return tunings;
    },

    addCustomTuning: function(key, tuningData) {
        if (!key || !tuningData || !tuningData.name || !tuningData.strings) {
            console.error('Invalid tuning data');
            return false;
        }

        if (tuningData.strings.length !== 6) {
            console.error('Tuning must have exactly 6 strings');
            return false;
        }

        for (let i = 0; i < tuningData.strings.length; i++) {
            const string = tuningData.strings[i];
            if (!string.note || !string.octave || !string.frequency) {
                console.error('Invalid string data at index', i);
                return false;
            }
        }

        this[key] = tuningData;
        
        try {
            const customTunings = JSON.parse(localStorage.getItem('customTunings')) || {};
            customTunings[key] = tuningData;
            localStorage.setItem('customTunings', JSON.stringify(customTunings));
            console.log('Custom tuning added:', key);
            return true;
        } catch (error) {
            console.error('Failed to save custom tuning:', error);
            return false;
        }
    },

    loadCustomTunings: function() {
        try {
            const customTunings = JSON.parse(localStorage.getItem('customTunings')) || {};
            Object.keys(customTunings).forEach(key => {
                this[key] = customTunings[key];
            });
            console.log('Loaded custom tunings:', Object.keys(customTunings));
        } catch (error) {
            console.error('Failed to load custom tunings:', error);
        }
    },

    removeCustomTuning: function(key) {
        if (this[key] && key !== 'standard') {
            delete this[key];
            
            try {
                const customTunings = JSON.parse(localStorage.getItem('customTunings')) || {};
                delete customTunings[key];
                localStorage.setItem('customTunings', JSON.stringify(customTunings));
                console.log('Custom tuning removed:', key);
                return true;
            } catch (error) {
                console.error('Failed to remove custom tuning:', error);
                return false;
            }
        }
        return false;
    },

    validateTuningData: function(tuningData) {
        if (!tuningData || typeof tuningData !== 'object') return false;
        if (!tuningData.name || typeof tuningData.name !== 'string') return false;
        if (!Array.isArray(tuningData.strings) || tuningData.strings.length !== 6) return false;

        for (let i = 0; i < tuningData.strings.length; i++) {
            const string = tuningData.strings[i];
            if (!string.note || !string.octave || !string.frequency) return false;
            if (typeof string.note !== 'string') return false;
            if (!Number.isInteger(string.octave) || string.octave < 0 || string.octave > 9) return false;
            if (typeof string.frequency !== 'number' || string.frequency <= 0) return false;
        }

        return true;
    },

    getStringNames: function(tuningKey) {
        const tuning = this.getTuning(tuningKey);
        return tuning.strings.map(string => `${string.note}${string.octave}`);
    },

    getFrequencyRange: function(tuningKey) {
        const tuning = this.getTuning(tuningKey);
        const frequencies = tuning.strings.map(string => string.frequency);
        return {
            min: Math.min(...frequencies),
            max: Math.max(...frequencies)
        };
    },

    findNearestString: function(frequency, tuningKey) {
        const tuning = this.getTuning(tuningKey);
        let nearestString = -1;
        let smallestDiff = Infinity;

        tuning.strings.forEach((string, index) => {
            const diff = Math.abs(frequency - string.frequency);
            if (diff < smallestDiff) {
                smallestDiff = diff;
                nearestString = index;
            }
        });

        return {
            index: nearestString,
            string: nearestString >= 0 ? tuning.strings[nearestString] : null,
            difference: smallestDiff
        };
    }
};

Tunings.loadCustomTunings();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = Tunings;
}