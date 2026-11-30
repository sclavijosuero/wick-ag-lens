// To run the build.js:
// >  node build.js
// ------------------------------------------

const fs = require('fs');
const path = require('path');

const sourceDir = path.join(__dirname, 'core');
const skillsSourceDir = path.join(__dirname, 'skills');
const samplesSourceDir = path.join(__dirname, 'samples');
const extensionDest = path.join(__dirname, 'extension', 'core');
const cliDest = path.join(__dirname, 'cli', 'core');
const cliSkillsDest = path.join(__dirname, 'cli', 'skills');
const cliSamplesDest = path.join(__dirname, 'cli', 'samples');

function buildTarget(src, dest, targetName) {
  try {
    // 1. Clean the destination directory if it already exists
    if (fs.existsSync(dest)) {
      fs.rmSync(dest, { recursive: true, force: true });
    }

    // 2. Create the destination directory structure
    fs.mkdirSync(dest, { recursive: true });

    // 3. Copy the files recursively (Requires Node.js 16.7.0+)
    fs.cpSync(src, dest, { recursive: true });
    
  } catch (err) {
    console.error(`❌ [Error] Failed to build ${targetName}:`, err);
    process.exit(1);
  }
}

console.log('Starting WICK-AG-Lens build process...\n');

buildTarget(sourceDir, extensionDest, 'Extension');
buildTarget(sourceDir, cliDest, 'CLI');
buildTarget(skillsSourceDir, cliSkillsDest, 'CLI Skills');
buildTarget(samplesSourceDir, cliSamplesDest, 'CLI Samples');

// The license must ship inside the npm package (npm only includes a LICENSE that sits in the package folder)
try {
  fs.copyFileSync(path.join(__dirname, 'LICENSE.md'), path.join(__dirname, 'cli', 'LICENSE.md'));
} catch (err) {
  console.error('❌ [Error] Failed to copy LICENSE.md into /cli:', err);
  process.exit(1);
}

// Final Success Messages
console.log('✅ WICK-AG-Lens v3.0.0 Build Complete.');
console.log('   📦 The /extension folder is ready for the Chrome Web Store.');
console.log('   🚀 The /cli folder (with /core, /skills/wick-ag-lens/SKILL.md and /samples) is ready for npm publishing.');