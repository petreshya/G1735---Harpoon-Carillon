const canvas = document.querySelector("#game-canvas");
const titleOverlay = document.querySelector("#title-overlay");
const startButton = document.querySelector("#start-button");
const howToButton = document.querySelector("#how-to-play-button");
const modal = document.querySelector("#how-to-modal");
const closeModalButton = document.querySelector("#close-modal-button");
const modalPlayButton = document.querySelector("#modal-play-button");
const pauseButton = document.querySelector("#pause-button");
const pauseIndicator = document.querySelector("#pause-indicator");
const fireButton = document.querySelector("#fire-button");
const reelButton = document.querySelector("#reel-button");
const restartButton = document.querySelector("#restart-button");
const soundButton = document.querySelector("#sound-button");
const soundLabel = document.querySelector("#sound-label");
const soundIcon = document.querySelector("#sound-icon");
const retryMessage = document.querySelector("#retry-message");
const retryText = document.querySelector("#retry-text");
const levelValue = document.querySelector("#level-value");
const targetChordValue = document.querySelector("#target-chord-value");
const bellProgressValue = document.querySelector("#bell-progress-value");
const tutorialCard = document.querySelector("#level-1-tutorial");
const tutorialStep = document.querySelector("#tutorial-step");
const tutorialPrompt = document.querySelector("#tutorial-prompt");
const levelCompleteOverlay = document.querySelector("#level-complete-overlay");
const levelCompleteTitle = document.querySelector("#level-complete-title");
const levelCompleteCopy = document.querySelector("#level-complete-copy");
const nextLevelButton = document.querySelector("#next-level-button");
const tutorialBellElements = [1, 3, 5].map((bellId) =>
  document.querySelector(`#tutorial-bell-${bellId}`)
);
let retryTimer = null;

let started = false;
let paused = false;
let modalWasPlaying = false;
let levelCompleteVisible = false;

function syncSoundButton() {
  if (!soundButton || !soundLabel || !soundIcon) {
    return;
  }

  const muted = window.HarpoonCarillonAudio?.isMuted() ?? false;
  soundButton.setAttribute("aria-pressed", String(muted));
  soundButton.setAttribute("aria-label", muted ? "Turn sound on" : "Mute sound");
  soundLabel.textContent = muted ? "Sound off" : "Sound on";
  soundIcon.textContent = muted ? "\u00D7" : "\u266A";
}

function syncProgressHud(progress) {
  const game = window.HarpoonCarillon;
  const level = game?.level ?? window.HarpoonCarillonLevels?.getLevel(1);
  if (!level || !levelValue || !targetChordValue || !bellProgressValue) {
    return;
  }

  levelValue.textContent = String(level.id);
  targetChordValue.textContent = level.sequence.join(" \u2192 ");
  targetChordValue.setAttribute("aria-label", `Target chord ${level.sequence.join(", ")}`);

  const currentProgress = Number.isInteger(progress)
    ? progress
    : game?.sequenceIndex ?? 0;
  bellProgressValue.textContent = `${Math.min(currentProgress, level.sequence.length)}/${level.sequence.length}`;
}

function syncTutorial(progress) {
  if (!tutorialCard || !tutorialStep || !tutorialPrompt) {
    return;
  }

  if (!started) {
    tutorialCard.hidden = true;
    return;
  }

  const game = window.HarpoonCarillon;
  const level = game?.level ?? window.HarpoonCarillonLevels?.getLevel(1);
  if (!level || level.id !== 1) {
    tutorialCard.hidden = true;
    return;
  }

  tutorialCard.hidden = false;
  const currentProgress = Number.isInteger(progress)
    ? progress
    : game?.sequenceIndex ?? 0;

  tutorialBellElements.forEach((element, index) => {
    if (!element) {
      return;
    }
    element.classList.remove("is-active", "is-complete");
    if (index < currentProgress) {
      element.classList.add("is-complete");
    }
  });

  if (currentProgress >= level.sequence.length) {
    tutorialCard.classList.add("is-complete");
    tutorialStep.textContent = "Sequence complete";
    tutorialPrompt.textContent = "Beautiful! The gate is opening";
    return;
  }

  tutorialCard.classList.remove("is-complete");
  const bellId = level.sequence[currentProgress];
  const bellElement = document.querySelector(`#tutorial-bell-${bellId}`);
  bellElement?.classList.add("is-active");
  tutorialStep.textContent = `Step ${currentProgress + 1} of ${level.sequence.length}`;
  tutorialPrompt.textContent = `Ring bell ${bellId}`;
}

const requestedLevel = Number(new URLSearchParams(window.location.search).get("level"));
if (requestedLevel === 2) {
  window.HarpoonCarillon?.setLevel(2);
}

function openHowToPlay() {
  modalWasPlaying = started && !paused;
  if (modalWasPlaying) {
    paused = true;
    window.HarpoonCarillon?.setState("paused");
  }
  if (typeof modal.showModal === "function") {
    modal.showModal();
  } else {
    modal.setAttribute("open", "");
  }
}

function closeHowToPlay() {
  if (typeof modal.close === "function") {
    modal.close();
  } else {
    modal.removeAttribute("open");
  }
  if (modalWasPlaying) {
    paused = false;
    window.HarpoonCarillon?.setState("playing");
  }
  modalWasPlaying = false;
}

function startGame() {
  started = true;
  paused = false;
  titleOverlay.classList.add("is-hidden");
  pauseIndicator.hidden = true;
  window.HarpoonCarillon?.setState("playing");
  syncProgressHud();
  syncTutorial();
  canvas.focus();
}

function advanceToNextLevel() {
  if (!levelCompleteVisible) {
    return;
  }

  const game = window.HarpoonCarillon;
  const currentLevel = game?.level?.id ?? 1;
  if (currentLevel === 2) {
    playAgain();
    return;
  }

  const nextLevel = 2;

  levelCompleteVisible = false;
  levelCompleteOverlay.hidden = true;
  game?.setLevel(nextLevel);
  window.history.replaceState({}, "", nextLevel === 2 ? "?level=2" : window.location.pathname);
  paused = false;
  game?.setState("playing");
  syncProgressHud(0);
  syncTutorial(0);
  canvas.focus();
}

function playAgain() {
  levelCompleteVisible = false;
  if (levelCompleteOverlay) {
    levelCompleteOverlay.hidden = true;
  }

  const game = window.HarpoonCarillon;
  window.history.replaceState({}, "", window.location.pathname);
  game?.setLevel(1);
  game?.resetLevel();
  paused = false;
  game?.setState("playing");
  syncProgressHud(0);
  syncTutorial(0);
  canvas.focus();
}

function resetCurrentLevel() {
  levelCompleteVisible = false;
  if (levelCompleteOverlay) {
    levelCompleteOverlay.hidden = true;
  }
  if (retryMessage) {
    retryMessage.hidden = true;
  }

  const game = window.HarpoonCarillon;
  if (game?.resetLevel) {
    game.resetLevel();
  } else {
    const currentLevel = game?.level?.id ?? 1;
    game?.setLevel(currentLevel);
  }

  paused = false;
  game?.setState("playing");
  syncProgressHud(0);
  syncTutorial(0);
  canvas.focus();
}

function togglePause() {
  if (!started) {
    return;
  }

  paused = !paused;
  pauseIndicator.hidden = !paused;
  pauseButton.setAttribute("aria-pressed", String(paused));
  pauseButton.querySelector("span:last-child").textContent = paused ? "Resume" : "Pause";
  window.HarpoonCarillon?.setState(paused ? "paused" : "playing");
}

window.addEventListener("game:statechange", (event) => {
  paused = event.detail.state === "paused";
  if (started) {
    pauseIndicator.hidden = !paused;
    pauseButton.setAttribute("aria-pressed", String(paused));
    pauseButton.querySelector("span:last-child").textContent = paused ? "Resume" : "Pause";
  }
});

startButton.addEventListener("click", startGame);
howToButton.addEventListener("click", openHowToPlay);
closeModalButton.addEventListener("click", closeHowToPlay);
modalPlayButton.addEventListener("click", () => {
  closeHowToPlay();
  startGame();
});
nextLevelButton?.addEventListener("click", advanceToNextLevel);
restartButton?.addEventListener("click", resetCurrentLevel);
pauseButton.addEventListener("click", togglePause);
fireButton.addEventListener("click", () => {
  if (started && !paused) {
    canvas.dispatchEvent(new CustomEvent("game:harpoon"));
  }
});
reelButton.addEventListener("click", () => {
  if (started && !paused) {
    canvas.dispatchEvent(new CustomEvent("game:reel"));
  }
});
soundButton?.addEventListener("click", () => {
  window.HarpoonCarillonAudio?.toggleMuted();
  syncSoundButton();
  syncProgressHud();
  syncTutorial();

  window.addEventListener("game:bellchange", (event) => {
    const progress = event.detail?.sequenceIndex;
    syncProgressHud(progress);
    syncTutorial(progress);

    const level = window.HarpoonCarillon?.level;
    if (progress === level?.sequence?.length) {
      levelCompleteVisible = true;
      if (levelCompleteOverlay && levelCompleteTitle && levelCompleteCopy) {
        if (level.id === 2) {
          levelCompleteTitle.textContent = "Final Victory!";
          levelCompleteCopy.textContent = "Both acoustic gates are unlocked.";
          nextLevelButton.textContent = "Play Again";
          const continueKey = levelCompleteOverlay.querySelector(".continue-key");
          if (continueKey) {
            continueKey.textContent = "Press Space to play again";
          }
        } else {
          levelCompleteTitle.textContent = "Congratulations!";
          levelCompleteCopy.textContent = "Level 1 complete.";
          nextLevelButton.textContent = "Next Level";
          const continueKey = levelCompleteOverlay.querySelector(".continue-key");
          if (continueKey) {
            continueKey.textContent = "Press Space to continue";
          }
        }
        levelCompleteOverlay.hidden = false;
      }
    }
  });

  window.addEventListener("game:levelchange", () => {
    levelCompleteVisible = false;
    if (levelCompleteOverlay) {
      levelCompleteOverlay.hidden = true;
    }
    syncProgressHud(0);
    syncTutorial(0);
  });
  syncProgressHud();
  syncTutorial();
});

window.addEventListener("game:bellselected", (event) => {
  if (!retryMessage || !retryText || !event.detail?.wrong) {
    return;
  }

  const targetBell = event.detail.activeBell;
  retryText.textContent = targetBell
    ? `Almost! Try bell ${targetBell.id}.`
    : "Almost! Try again.";
  retryMessage.hidden = false;

  window.clearTimeout(retryTimer);
  retryTimer = window.setTimeout(() => {
    retryMessage.hidden = true;
  }, 2200);
});

modal.addEventListener("click", (event) => {
  if (event.target === modal) {
    closeHowToPlay();
  }
});

window.addEventListener("keydown", (event) => {
  if (event.code === "Escape" && modal.open) {
    closeHowToPlay();
  }

  if (event.code === "Space" && levelCompleteVisible) {
    event.preventDefault();
    advanceToNextLevel();
    return;
  }

  if (["1", "3", "5"].includes(event.key) && started && !paused) {
    event.preventDefault();
    canvas.dispatchEvent(new CustomEvent("game:bellselect", {
      detail: { bellId: Number(event.key) }
    }));
  }

  if (event.key.toLowerCase() === "r" && started && !paused) {
    event.preventDefault();
    resetCurrentLevel();
  }

  if (event.code === "Space" && started && !paused) {
    event.preventDefault();
    fireButton.click();
  }

  if (event.key.toLowerCase() === "p") {
    togglePause();
  }

  if (event.key.toLowerCase() === "m") {
    window.HarpoonCarillonAudio?.toggleMuted();
    syncSoundButton();
  }
});

syncSoundButton();
