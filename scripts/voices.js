// Fetches the voice models that the Windows app carries inside: node scripts/voices.js
const fs = require('fs'), path = require('path'), crypto = require('crypto'), dir = path.join(__dirname, '..', 'res', 'voice');
const java = fs.readFileSync(path.join(__dirname, '../android/src/main/java/com/littlelibrary/xiaoshu/Voice.java'), 'utf8');
(async () => {
  for (const [, name, size, sha] of java.matchAll(/new Part\("(\w+)", (\d+), "(\w+)"\)/g)) {
    const f = path.join(dir, name + '.onnx'); if (fs.existsSync(f) && fs.statSync(f).size === +size) continue;
    const r = await fetch(`https://github.com/pinganrufeng/little-library/releases/download/voice-1/${name}.onnx`); if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer()); if (crypto.createHash('sha256').update(b).digest('hex') !== sha) throw new Error(name + ' arrived damaged'); fs.writeFileSync(f, b); console.log(name);
  }
})();
