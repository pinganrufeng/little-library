// Writes latest.json, which tells the apps about a new version: node scripts/latest.js <folder with the install files>
const fs = require('fs'), path = require('path'), crypto = require('crypto'), dir = process.argv[2], { version } = require('../package.json'), PAGE = `https://github.com/pinganrufeng/little-library/releases/download/v${version}/`;
const one = f => { const b = fs.readFileSync(path.join(dir, f)); return { url: PAGE + f, size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') }; };
fs.writeFileSync(path.join(dir, 'latest.json'), JSON.stringify({ version, notes: require('../docs/notes.json')[version], windows: one('Little-Library-Setup.exe'), android: { arm64: one('Little-Library.apk'), arm: one('Little-Library-older-phones.apk') } }, null, 1));
