// AUTO-GENERATED from macOS Sequoia SDK (FULL)
// Generated: 2026-01-25
// Total symbols: 8,804
// With version info: 3,235

const fs = require('fs');
const path = require('path');

let SDK_SYMBOLS = {};

// Load the full JSON database
const jsonPath = path.join(__dirname, 'sdk-full.json');
if (fs.existsSync(jsonPath)) {
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    SDK_SYMBOLS = data;
}

module.exports = { SDK_SYMBOLS };


// Patent Pending, Owner Daryll Clint Anderson
