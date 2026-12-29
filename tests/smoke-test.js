const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const index = read("index.html");
const levels = read("src/levels.js");
const app = read("src/app.js");
const script = read("src/script.js");
const styles = read("styles.css");

assert(index.includes('id="game-canvas"'), "Missing game canvas");
assert(index.includes('id="how-to-modal"'), "Missing How to Play modal");
assert(index.includes('id="restart-button"'), "Missing restart button");
assert(index.includes('id="level-complete-overlay"'), "Missing level complete overlay");

assert(/sequence:\s*Object\.freeze\(\[1,\s*3,\s*5\]\)/.test(levels), "Level 1 sequence is incorrect");
assert(/sequence:\s*Object\.freeze\(\[3,\s*1,\s*5\]\)/.test(levels), "Level 2 sequence is incorrect");

assert(app.includes('event.key.toLowerCase() === "r"'), "Missing R reset shortcut");
assert(app.includes('event.code === "Space"'), "Missing Space continuation shortcut");
assert(app.includes("function resetCurrentLevel"), "Missing restart function");
assert(app.includes("function playAgain"), "Missing Play Again function");
assert(app.includes("game:bellchange"), "Missing sequence completion listener");

assert(script.includes("drawSkyWhale"), "Missing sky whales");
assert(script.includes("drawLanterns"), "Missing Level 2 lanterns");
assert(script.includes("drawAcousticGate"), "Missing acoustic gate");
assert(script.includes("drawHarpoonLauncher"), "Missing harpoon launcher");
assert(script.includes("requestAnimationFrame"), "Missing animation loop");
assert(script.includes("resetLevel()"), "Missing game reset implementation");

assert(styles.includes("repeat(5, 1fr)"), "Missing five-action control layout");
assert(styles.includes("@media (max-width: 620px)"), "Missing mobile layout");
assert(styles.includes("@media (prefers-reduced-motion: reduce)"), "Missing reduced-motion support");

console.log("Smoke test passed: structure, levels, controls, renderer, reset, and responsive checks.");
