(function () {
  "use strict";

  const VIEW_WIDTH = 1280;
  const VIEW_HEIGHT = 720;

  class StateManager {
    constructor(initialState = "title") {
      this.state = initialState;
      this.listeners = new Set();
    }

    setState(nextState) {
      if (nextState === this.state) {
        return;
      }

      const previousState = this.state;
      this.state = nextState;
      this.listeners.forEach((listener) => listener(nextState, previousState));
    }

    subscribe(listener) {
      this.listeners.add(listener);
      listener(this.state, null);
      return () => this.listeners.delete(listener);
    }

    is(...states) {
      return states.includes(this.state);
    }
  }

  class HarpoonCarillonGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.states = new StateManager("title");
      this.lastTimestamp = 0;
      this.elapsed = 0;
      this.frameRequest = null;
      this.width = VIEW_WIDTH;
      this.height = VIEW_HEIGHT;
      this.score = 0;
      this.depth = 0;
      this.energy = 100;
      this.visualTime = 0;
      this.level = window.HarpoonCarillonLevels?.getLevel(1) ?? null;
      this.sequenceIndex = 0;
      this.harpoonPulse = 0;
      this.reelPulse = 0;
      this.hoveredBellId = null;
      this.selectedBellId = null;
      this.correctBellIds = [];
      this.wrongBellId = null;
      this.wrongBellPulse = 0;
      this.bellPulse = 0;
      this.bellPositions = [
        { id: 1, x: 340, y: 430 },
        { id: 3, x: 640, y: 390 },
        { id: 5, x: 940, y: 430 }
      ];
      this.harpoonAnimation = null;
      this.gateOpening = false;
      this.gateOpenAmount = 0;
      this.gateParticles = [];
      this.tutorialActive = this.level?.id === 1;
      this.victoryResetTimer = null;

      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);

      canvas.addEventListener("pointermove", (event) => {
        const bounds = canvas.getBoundingClientRect();
        const pointerX = ((event.clientX - bounds.left) / bounds.width) * VIEW_WIDTH;
        const pointerY = ((event.clientY - bounds.top) / bounds.height) * VIEW_HEIGHT;
        this.hoveredBellId = this.findHoveredBell(pointerX, pointerY);
        canvas.style.cursor = this.hoveredBellId ? "pointer" : "default";
      });

      canvas.addEventListener("pointerleave", () => {
        this.hoveredBellId = null;
        canvas.style.cursor = "default";
      });

      canvas.addEventListener("pointerdown", (event) => {
        if (!this.states.is("playing")) {
          return;
        }

        const bounds = canvas.getBoundingClientRect();
        const pointerX = ((event.clientX - bounds.left) / bounds.width) * VIEW_WIDTH;
        const pointerY = ((event.clientY - bounds.top) / bounds.height) * VIEW_HEIGHT;
        const bellId = this.findHoveredBell(pointerX, pointerY);
        if (bellId) {
          this.selectBell(bellId);
        }
      });

      canvas.addEventListener("game:bellselect", (event) => {
        if (this.states.is("playing") && event.detail?.bellId) {
          this.selectBell(event.detail.bellId);
        }
      });

      canvas.addEventListener("game:harpoon", () => {
        if (this.states.is("playing")) {
          this.harpoonPulse = 1;
          this.energy = Math.max(0, this.energy - 4);
        }
      });

      canvas.addEventListener("game:reel", () => {
        if (this.states.is("playing")) {
          this.reelPulse = 1;
          this.score += 25;
        }
      });

      this.states.subscribe((state, previousState) => {
        if (state === "paused") {
          this.lastTimestamp = 0;
        }
        window.dispatchEvent(new CustomEvent("game:statechange", {
          detail: { state, previousState }
        }));
      });

      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.states.is("playing")) {
          this.setState("paused");
        }
      });

      this.resize();
      this.frameRequest = requestAnimationFrame((timestamp) => this.loop(timestamp));
    }

    setState(state) {
      this.states.setState(state);
    }

    resetLevel() {
      if (this.victoryResetTimer) {
        window.clearTimeout(this.victoryResetTimer);
        this.victoryResetTimer = null;
      }

      this.sequenceIndex = 0;
      this.correctBellIds = [];
      this.wrongBellId = null;
      this.wrongBellPulse = 0;
      this.selectedBellId = null;
      this.hoveredBellId = null;
      this.bellPulse = 0;
      this.harpoonPulse = 0;
      this.reelPulse = 0;
      this.harpoonAnimation = null;
      this.gateOpening = false;
      this.gateOpenAmount = 0;
      this.gateParticles = [];
      this.elapsed = 0;
      this.lastTimestamp = 0;

      window.dispatchEvent(new CustomEvent("game:bellchange", {
        detail: {
          bell: this.getActiveBell(),
          sequenceIndex: 0
        }
      }));
    }

    setLevel(levelId) {
      const nextLevel = window.HarpoonCarillonLevels?.getLevel(levelId);
      if (!nextLevel) {
        return false;
      }

      this.level = nextLevel;
      this.sequenceIndex = 0;
      this.correctBellIds = [];
      this.gateOpening = false;
      this.gateOpenAmount = 0;
      this.gateParticles = [];
      this.wrongBellId = null;
      this.wrongBellPulse = 0;
      this.tutorialActive = nextLevel.id === 1;
      window.dispatchEvent(new CustomEvent("game:levelchange", {
        detail: {
          level: nextLevel,
          activeBell: this.getActiveBell()
        }
      }));
      return true;
    }

    getActiveBell() {
      if (!this.level) {
        return null;
      }
      const bellId = this.level.sequence[this.sequenceIndex] ?? null;
      return window.HarpoonCarillonLevels?.getBell(bellId) ?? null;
    }

    advanceSequence() {
      if (!this.level) {
        return null;
      }

      this.sequenceIndex = (this.sequenceIndex + 1) % this.level.sequence.length;
      const activeBell = this.getActiveBell();
      window.dispatchEvent(new CustomEvent("game:bellchange", {
        detail: { bell: activeBell, sequenceIndex: this.sequenceIndex }
      }));
      return activeBell;
    }

    selectBell(bellId) {
      const bell = window.HarpoonCarillonLevels?.getBell(bellId);
      if (!bell) {
        return null;
      }

      this.selectedBellId = bellId;
      this.bellPulse = 1;
      this.wrongBellId = null;
      this.wrongBellPulse = 0;
      const target = this.bellPositions.find((position) => position.id === bellId);
      if (target) {
        this.harpoonAnimation = {
          elapsed: 0,
          duration: 1.55,
          targetX: target.x,
          targetY: target.y - 16
        };
        this.harpoonPulse = 1;
        this.reelPulse = 0;
      }
      window.HarpoonCarillonAudio?.playBell(bell.frequency);

      const activeBell = this.getActiveBell();
      if (activeBell?.id === bellId) {
        const completedIndex = this.sequenceIndex;
        const sequenceLength = this.level.sequence.length;
        this.correctBellIds.push(bellId);
        this.correctBellIds = this.correctBellIds.slice(-sequenceLength);
        this.sequenceIndex = (completedIndex + 1) % sequenceLength;

        if (completedIndex === sequenceLength - 1) {
          window.HarpoonCarillonAudio?.playVictoryChord();
          this.sequenceIndex = sequenceLength;
          this.correctBellIds = [...this.level.sequence];
          this.gateOpening = true;
          this.gateOpenAmount = 0;

          window.dispatchEvent(new CustomEvent("game:bellchange", {
            detail: {
              bell: null,
              sequenceIndex: this.sequenceIndex
            }
          }));

          this.victoryResetTimer = window.setTimeout(() => {
            if (!this.level || this.sequenceIndex !== sequenceLength) {
              return;
            }
            this.sequenceIndex = 0;
            this.correctBellIds = [];
            this.gateOpening = false;
            this.gateOpenAmount = 0;
            this.gateParticles = [];
            window.dispatchEvent(new CustomEvent("game:bellchange", {
              detail: {
                bell: this.getActiveBell(),
                sequenceIndex: this.sequenceIndex
              }
            }));
          }, 1400);
        }

        window.dispatchEvent(new CustomEvent("game:bellchange", {
          detail: {
            bell: this.getActiveBell(),
            sequenceIndex: this.sequenceIndex
          }
        }));
      } else {
        this.wrongBellId = bellId;
        this.wrongBellPulse = 1;
        window.HarpoonCarillonAudio?.playWrongNote();
      }

      window.dispatchEvent(new CustomEvent("game:bellselected", {
        detail: {
          bell,
          wrong: !activeBell || activeBell.id !== bellId,
          activeBell: this.getActiveBell()
        }
      }));
      return bell;
    }

    getState() {
      return this.states.state;
    }

    resize() {
      const bounds = this.canvas.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) {
        return;
      }

      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(bounds.width * pixelRatio);
      this.canvas.height = Math.round(bounds.height * pixelRatio);

      this.width = VIEW_WIDTH;
      this.height = VIEW_HEIGHT;
      this.scaleX = this.canvas.width / VIEW_WIDTH;
      this.scaleY = this.canvas.height / VIEW_HEIGHT;
    }

    update(deltaTime) {
      this.visualTime += deltaTime;
      if (this.gateOpening) {
        this.gateOpenAmount = Math.min(1, this.gateOpenAmount + deltaTime * 0.72);
        if (this.gateParticles.length < 36 && Math.random() < deltaTime * 24) {
          this.gateParticles.push({
            x: (Math.random() - 0.5) * 260,
            y: 215 + Math.random() * 80,
            vx: (Math.random() - 0.5) * 38,
            vy: -24 - Math.random() * 48,
            life: 1,
            size: 3 + Math.random() * 5,
            color: ["#fff8d8", "#ffd978", "#92d7c2", "#ff9e91"][Math.floor(Math.random() * 4)]
          });
        }
      }

      this.gateParticles.forEach((particle) => {
        particle.x += particle.vx * deltaTime;
        particle.y += particle.vy * deltaTime;
        particle.vy -= 10 * deltaTime;
        particle.life -= deltaTime * 0.38;
      });
      this.gateParticles = this.gateParticles.filter((particle) => particle.life > 0);
      if (this.harpoonAnimation) {
        this.harpoonAnimation.elapsed += deltaTime;
        if (this.harpoonAnimation.elapsed >= this.harpoonAnimation.duration) {
          this.harpoonAnimation = null;
          this.reelPulse = 0;
        }
      }

      if (!this.states.is("playing")) {
        return;
      }

      this.elapsed += deltaTime;
      this.depth = (this.elapsed * 2.4) % 999;
      this.energy = Math.min(100, this.energy + deltaTime * 1.25);
      this.harpoonPulse = Math.max(0, this.harpoonPulse - deltaTime * 2.4);
      this.reelPulse = Math.max(0, this.reelPulse - deltaTime * 2.4);
      this.bellPulse = Math.max(0, this.bellPulse - deltaTime * 2.8);
      this.wrongBellPulse = Math.max(0, this.wrongBellPulse - deltaTime * 2.2);

      const depthElement = document.querySelector("#depth-value");
      const scoreElement = document.querySelector("#score-value");
      const energyElement = document.querySelector("#energy-fill");
      const energyMeter = document.querySelector(".energy-meter");

      if (depthElement) {
        depthElement.textContent = `${Math.floor(this.depth)} m`;
      }
      if (scoreElement) {
        scoreElement.textContent = String(this.score).padStart(6, "0");
      }
      if (energyElement) {
        energyElement.style.width = `${this.energy}%`;
      }
      if (energyMeter) {
        energyMeter.setAttribute("aria-valuenow", String(Math.round(this.energy)));
      }
    }

    draw() {
      const context = this.context;
      context.setTransform(this.scaleX || 1, 0, 0, this.scaleY || 1, 0, 0);
      context.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

      this.drawSky(context);
      this.drawCloud(context, 115, 92, 0.92, 8);
      this.drawCloud(context, 430, 150, 0.72, 17);
      this.drawCloud(context, 800, 82, 1.12, 25);
      this.drawCloud(context, 1120, 178, 0.82, 12);
      this.drawSkyWhale(context, 260, 260, 0.78, 22, 1);
      this.drawSkyWhale(context, 760, 390, 1.05, 14, 2);
      this.drawSkyWhale(context, 1125, 260, 0.58, 31, 3);
      this.drawAcousticGate(context);
      this.drawDockPlatforms(context);
      if (this.level?.id === 2) {
        this.drawLanterns(context);
      }
      this.drawMusicalBells(context);

      const gradient = context.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
      gradient.addColorStop(0, "rgba(169, 216, 239, 0)");
      gradient.addColorStop(0.62, "rgba(114, 178, 207, 0.12)");
      gradient.addColorStop(1, "rgba(87, 152, 181, 0.34)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

      context.save();
      context.globalAlpha = 0.7;
      context.fillStyle = "#ffffff";
      for (let index = 0; index < 18; index += 1) {
        const x = ((index * 83 + this.elapsed * 9) % (VIEW_WIDTH + 80)) - 40;
        const y = 80 + (index * 47) % 520;
        context.beginPath();
        context.arc(x, y, 3 + (index % 3), 0, Math.PI * 2);
        context.fill();
      }
      context.restore();

      this.drawHarpoonLauncher(context);

      if (this.states.is("paused")) {
        context.fillStyle = "rgba(223, 243, 255, 0.18)";
        context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      }
    }

    drawSky(context) {
      const background = this.level?.background;
      const sky = context.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
      sky.addColorStop(0, background?.top ?? "#dff3ff");
      sky.addColorStop(0.28, background?.middle ?? "#b7def1");
      sky.addColorStop(0.64, background?.lower ?? "#91c9df");
      sky.addColorStop(1, background?.horizon ?? "#74aec4");
      context.fillStyle = sky;
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

      if (this.level?.id === 2) {
        const sunsetGlow = context.createRadialGradient(940, 330, 20, 940, 330, 220);
        sunsetGlow.addColorStop(0, "rgba(255, 248, 196, 0.96)");
        sunsetGlow.addColorStop(0.28, "rgba(255, 196, 145, 0.58)");
        sunsetGlow.addColorStop(1, "rgba(255, 196, 145, 0)");
        context.fillStyle = sunsetGlow;
        context.fillRect(720, 110, 440, 440);

        context.fillStyle = "#fff2b4";
        context.beginPath();
        context.arc(940, 330, 58, 0, Math.PI * 2);
        context.fill();

        context.strokeStyle = "rgba(255, 250, 240, 0.42)";
        context.lineWidth = 4;
        for (let index = 0; index < 3; index += 1) {
          context.beginPath();
          context.arc(940, 330, 82 + index * 28 + Math.sin(this.visualTime) * 3, 0, Math.PI * 2);
          context.stroke();
        }
      }

      const sunGlow = context.createRadialGradient(1040, 118, 8, 1040, 118, 150);
      sunGlow.addColorStop(0, "rgba(255, 248, 196, 0.92)");
      sunGlow.addColorStop(0.32, "rgba(255, 244, 193, 0.46)");
      sunGlow.addColorStop(1, "rgba(255, 244, 193, 0)");
      context.fillStyle = sunGlow;
      context.fillRect(890, 0, 300, 268);

      context.fillStyle = "#fff5b8";
      context.beginPath();
      context.arc(1040, 118, 42, 0, Math.PI * 2);
      context.fill();
    }

    drawCloud(context, baseX, baseY, scale, speed) {
      const driftWidth = VIEW_WIDTH + 220;
      const levelSpeed = this.level?.id === 2 ? 1.28 : 1;
      const x = ((baseX + this.visualTime * speed * levelSpeed) % driftWidth) - 110;
      const bob = Math.sin(this.visualTime * (this.level?.id === 2 ? 0.48 : 0.35) + baseY) * (this.level?.id === 2 ? 8 : 5);
      const y = baseY + bob;

      context.save();
      context.translate(x, y);
      context.scale(scale, scale);
      context.fillStyle = this.level?.background?.cloud ?? "#fdfefe";
      context.strokeStyle = "rgba(92, 145, 171, 0.12)";
      context.lineWidth = 4;

      context.beginPath();
      context.arc(-62, 10, 34, Math.PI * 0.85, Math.PI * 1.95);
      context.arc(-18, -4, 48, Math.PI, Math.PI * 1.92);
      context.arc(38, 7, 38, Math.PI, Math.PI * 1.9);
      context.arc(68, 16, 24, Math.PI * 1.05, Math.PI * 1.82);
      context.quadraticCurveTo(54, 48, -70, 42);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = "rgba(195, 224, 236, 0.32)";
      context.beginPath();
      context.ellipse(-2, 39, 80, 9, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    drawLanterns(context) {
      const lanterns = [
        { x: 170, y: 300, scale: 0.82, phase: 0 },
        { x: 1050, y: 260, scale: 0.68, phase: 2.1 },
        { x: 790, y: 470, scale: 0.58, phase: 4.2 }
      ];

      lanterns.forEach((lantern) => {
        const bob = Math.sin(this.visualTime * 0.68 + lantern.phase) * 12;
        const sway = Math.sin(this.visualTime * 0.42 + lantern.phase) * 8;
        const x = lantern.x + sway;
        const y = lantern.y + bob;

        context.save();
        context.translate(x, y);
        context.scale(lantern.scale, lantern.scale);

        context.save();
        context.globalAlpha = 0.26;
        context.fillStyle = "#ffd978";
        context.beginPath();
        context.arc(0, 0, 58, 0, Math.PI * 2);
        context.fill();
        context.restore();

        context.strokeStyle = "#38586f";
        context.fillStyle = "#ffb56b";
        context.lineWidth = 5;
        context.beginPath();
        context.moveTo(-28, -38);
        context.quadraticCurveTo(-38, -18, -28, 28);
        context.quadraticCurveTo(0, 40, 28, 28);
        context.quadraticCurveTo(38, -18, 28, -38);
        context.closePath();
        context.fill();
        context.stroke();

        context.fillStyle = "#fff2b4";
        context.beginPath();
        context.ellipse(0, 2, 12, 22, 0, 0, Math.PI * 2);
        context.fill();

        context.strokeStyle = "#38586f";
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(-28, -38);
        context.lineTo(28, -38);
        context.moveTo(-28, 28);
        context.lineTo(28, 28);
        context.moveTo(-20, -38);
        context.quadraticCurveTo(-14, -58, 0, -58);
        context.quadraticCurveTo(14, -58, 20, -38);
        context.stroke();
        context.restore();
      });
    }

    findHoveredBell(pointerX, pointerY) {
      for (const position of this.bellPositions) {
        const dx = pointerX - position.x;
        const dy = pointerY - position.y;
        if (dx * dx + dy * dy <= 78 * 78) {
          return position.id;
        }
      }
      return null;
    }

    drawMusicalBells(context) {
      const bells = window.HarpoonCarillonLevels?.bells;
      if (!bells) {
        return;
      }

      this.bellPositions.forEach((position, index) => {
        const bell = bells[position.id];
        if (!bell) {
          return;
        }

        const hovered = this.hoveredBellId === bell.id;
        const selected = this.selectedBellId === bell.id;
        const correctlyStruck = this.correctBellIds.includes(bell.id);
        const wrong = this.wrongBellId === bell.id;
        const activeTarget = this.tutorialActive
          && this.sequenceIndex < this.level.sequence.length
          && this.level.sequence[this.sequenceIndex] === bell.id;
        const ringScale = selected ? 1 + this.bellPulse * 0.08 : wrong ? 1 - this.wrongBellPulse * 0.04 : 1;
        const sway = Math.sin(this.visualTime * 0.9 + index * 1.25) * (hovered ? 8 : 4);
        const y = position.y + Math.sin(this.visualTime * 0.55 + index) * 3;

        context.save();
        context.translate(position.x + sway, y);
        context.scale(ringScale, ringScale);

        if (activeTarget) {
          context.save();
          context.globalAlpha = 0.48 + Math.sin(this.visualTime * 3.2) * 0.12;
          context.strokeStyle = "#fff8d8";
          context.fillStyle = "#fff8d8";
          context.lineWidth = 7;
          context.beginPath();
          context.arc(0, -5, 112 + Math.sin(this.visualTime * 3) * 5, 0, Math.PI * 2);
          context.stroke();
          context.restore();
        }

        if (hovered || correctlyStruck || wrong) {
          context.save();
          context.globalAlpha = wrong ? 0.46 : correctlyStruck ? 0.42 : 0.38;
          context.fillStyle = wrong ? "#ef8d78" : correctlyStruck ? "#92d7c2" : bell.color;
          context.beginPath();
          context.arc(0, -5, 92, 0, Math.PI * 2);
          context.fill();
          context.restore();
        }

        context.strokeStyle = "#38586f";
        context.fillStyle = "#38586f";
        context.lineWidth = 6;
        context.beginPath();
        context.moveTo(0, -150);
        context.quadraticCurveTo(-sway * 0.25, -105, 0, -72);
        context.stroke();

        context.fillStyle = "#fffaf0";
        context.beginPath();
        context.arc(0, -69, 12, 0, Math.PI * 2);
        context.fill();
        context.stroke();

        context.fillStyle = bell.color;
        context.lineJoin = "round";
        context.beginPath();
        context.moveTo(-48, -30);
        context.bezierCurveTo(-43, -58, -28, -68, 0, -68);
        context.bezierCurveTo(28, -68, 43, -58, 48, -30);
        context.quadraticCurveTo(58, 8, 68, 18);
        context.bezierCurveTo(42, 34, -42, 34, -68, 18);
        context.quadraticCurveTo(-58, 8, -48, -30);
        context.closePath();
        context.fill();
        context.stroke();

        context.fillStyle = bell.accent;
        context.beginPath();
        context.ellipse(0, 20, 68, 14, 0, 0, Math.PI * 2);
        context.fill();
        context.stroke();

        context.fillStyle = "rgba(255, 255, 255, 0.7)";
        context.beginPath();
        context.ellipse(-20, -28, 13, 24, -0.5, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = "#38586f";
        context.beginPath();
        context.arc(0, 38, 12, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = hovered ? "#fff8d8" : "#38586f";
        context.strokeStyle = "#38586f";
        context.lineWidth = hovered ? 6 : 4;
        context.beginPath();
        context.arc(0, -16, hovered ? 27 : 24, 0, Math.PI * 2);
        context.fill();
        context.stroke();

        context.fillStyle = "#ffffff";
        context.font = "900 28px 'Trebuchet MS', sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(String(bell.id), 0, -16);

        context.fillStyle = "#38586f";
        context.beginPath();
        context.roundRect(-54, 55, 108, 34, 17);
        context.fill();

        context.fillStyle = "#fffaf0";
        context.font = "900 14px 'Trebuchet MS', sans-serif";
        context.letterSpacing = "1px";
        context.fillText(`${bell.name} / ${bell.note}`, 0, 72);

        context.restore();
      });
    }

    drawSkyWhale(context, baseX, baseY, scale, speed, variant) {
      const routeWidth = VIEW_WIDTH + 420;
      const levelSpeed = this.level?.id === 2 ? 1.34 : 1;
      const x = ((baseX + this.visualTime * speed * levelSpeed) % routeWidth) - 210;
      const y = baseY + Math.sin(this.visualTime * (this.level?.id === 2 ? 0.58 : 0.42) + variant * 1.7) * (this.level?.id === 2 ? 24 : 18);
      const bodyColor = variant === 2 ? "#e8d8ff" : variant === 3 ? "#bfe8d7" : "#c9e7f5";
      const finColor = variant === 2 ? "#c9b7e8" : variant === 3 ? "#91ccb9" : "#91bfd2";
      const tailSway = Math.sin(this.visualTime * 1.5 + variant) * 7;

      context.save();
      context.translate(x, y);
      context.scale(scale, scale);

      context.save();
      context.globalAlpha = 0.16;
      context.fillStyle = "#38586f";
      context.beginPath();
      context.ellipse(-5, 94, 82, 14, -0.05, 0, Math.PI * 2);
      context.fill();
      context.restore();

      context.strokeStyle = "#38586f";
      context.lineWidth = 5;
      context.lineJoin = "round";

      context.fillStyle = bodyColor;
      context.beginPath();
      context.moveTo(-106, 18);
      context.bezierCurveTo(-78, -28, 28, -48, 94, -12);
      context.bezierCurveTo(122, 2, 116, 46, 82, 58);
      context.bezierCurveTo(28, 78, -68, 54, -106, 18);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = finColor;
      context.beginPath();
      context.moveTo(-18, 52);
      context.quadraticCurveTo(-10, 88, 26, 92);
      context.quadraticCurveTo(42, 70, 34, 48);
      context.closePath();
      context.fill();
      context.stroke();

      context.beginPath();
      context.moveTo(82, 43);
      context.quadraticCurveTo(118, 32, 150, 12 + tailSway);
      context.quadraticCurveTo(132, 44, 152, 68 - tailSway);
      context.quadraticCurveTo(116, 66, 88, 54);
      context.closePath();
      context.fill();
      context.stroke();

      context.beginPath();
      context.moveTo(-18, -35);
      context.quadraticCurveTo(-38, -78, -68, -82);
      context.quadraticCurveTo(-50, -48, -42, -25);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = "#38586f";
      context.beginPath();
      context.arc(-76, 8, 5, 0, Math.PI * 2);
      context.fill();

      context.strokeStyle = "#38586f";
      context.lineWidth = 3;
      context.beginPath();
      context.arc(-58, 28, 18, 0.15, 1.8);
      context.stroke();

      context.fillStyle = "rgba(255, 255, 255, 0.75)";
      context.beginPath();
      context.ellipse(-22, -20, 42, 10, -0.12, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    drawAcousticGate(context) {
      const bob = Math.sin(this.visualTime * 0.48) * 5;
      const centerX = 640;
      const topY = 245 + bob;
      const glow = 0.55 + Math.sin(this.visualTime * 2.1) * 0.22;
      const runeColors = ["#ff9e91", "#a9d8ef", "#ffd978"];
      const openEase = 1 - Math.pow(1 - this.gateOpenAmount, 3);

      context.save();
      context.translate(centerX, topY);

      context.save();
      context.globalAlpha = 0.16 + glow * 0.12;
      context.fillStyle = "#fff8d8";
      context.beginPath();
      context.ellipse(0, 145, 210, 190, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();

      context.fillStyle = "#8fa9b3";
      context.strokeStyle = "#38586f";
      context.lineWidth = 7;
      context.beginPath();
      context.moveTo(-145, 285);
      context.lineTo(-145, 70);
      context.quadraticCurveTo(-145, -25, 0, -38);
      context.quadraticCurveTo(145, -25, 145, 70);
      context.lineTo(145, 285);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = "#d7e8ed";
      context.save();
      context.translate(-58 - openEase * 68, 0);
      context.beginPath();
      context.moveTo(-58, 270);
      context.lineTo(-58, 82);
      context.quadraticCurveTo(-58, 8, 58, -4);
      context.quadraticCurveTo(58, 8, 58, 82);
      context.lineTo(58, 270);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();

      context.save();
      context.translate(58 + openEase * 68, 0);
      context.beginPath();
      context.moveTo(-58, 270);
      context.lineTo(-58, 82);
      context.quadraticCurveTo(-58, 8, 58, -4);
      context.quadraticCurveTo(58, 8, 58, 82);
      context.lineTo(58, 270);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();

      context.save();
      context.beginPath();
      context.arc(0, 104, 78, 0, Math.PI * 2);
      context.clip();
      const opening = context.createLinearGradient(0, 30, 0, 180);
      opening.addColorStop(0, "rgba(223, 243, 255, 0.95)");
      opening.addColorStop(0.65, "rgba(169, 216, 239, 0.82)");
      opening.addColorStop(1, "rgba(120, 185, 216, 0.95)");
      context.fillStyle = opening;
      context.fillRect(-78, 26, 156, 156);
      context.restore();

      context.strokeStyle = "#38586f";
      context.lineWidth = 8;
      context.beginPath();
      context.arc(0, 104, 78, Math.PI, Math.PI * 2);
      context.stroke();

      context.lineWidth = 4;
      context.strokeStyle = "#fffaf0";
      for (let index = 0; index < 3; index += 1) {
        context.beginPath();
        context.arc(0, 104, 46 + index * 22, Math.PI * 0.12, Math.PI * 0.88);
        context.stroke();
      }

      const runePositions = [
        { x: -76, y: 172, symbol: "◯", phase: 0 },
        { x: 0, y: 196, symbol: "◇", phase: 1.8 },
        { x: 76, y: 172, symbol: "◬", phase: 3.6 }
      ];

      runePositions.forEach((rune, index) => {
        const pulse = 0.72 + Math.sin(this.visualTime * 2.4 + rune.phase) * 0.28;
        context.save();
        context.translate(rune.x, rune.y);
        context.globalAlpha = pulse;
        context.fillStyle = runeColors[index];
        context.strokeStyle = "#38586f";
        context.lineWidth = 4;
        context.beginPath();
        context.arc(0, 0, 24, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillStyle = "#38586f";
        context.font = "900 22px 'Trebuchet MS', sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(rune.symbol, 0, 0);
        context.restore();
      });

      const activeSequence = this.level?.sequence ?? [1, 3, 5];
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.font = "900 15px 'Trebuchet MS', sans-serif";

      activeSequence.forEach((bellId, index) => {
        const bell = window.HarpoonCarillonLevels?.getBell(bellId);
        if (!bell) {
          return;
        }

        const sealX = -70 + index * 70;
        const sealY = -18;
        const completed = index < this.sequenceIndex;
        const active = index === this.sequenceIndex;
        context.save();
        context.translate(sealX, sealY);
        context.fillStyle = completed ? "#92d7c2" : active ? "#ffd978" : "#fffaf0";
        context.strokeStyle = "#38586f";
        context.lineWidth = 5;
        context.beginPath();
        context.roundRect(-30, -22, 60, 44, 14);
        context.fill();
        context.stroke();

        context.fillStyle = completed || active ? "#38586f" : "#839aa5";
        context.font = "900 20px 'Trebuchet MS', sans-serif";
        context.fillText(completed ? "◆" : String(bellId), 0, 1);
        context.restore();
      });

      context.fillStyle = "#38586f";
      context.beginPath();
      context.moveTo(-10, -32);
      context.quadraticCurveTo(0, -52, 10, -32);
      context.quadraticCurveTo(20, -12, 0, -4);
      context.quadraticCurveTo(-20, -12, -10, -32);
      context.closePath();
      context.fill();

      if (this.gateOpening) {
        context.save();
        context.globalCompositeOperation = "screen";
        this.gateParticles.forEach((particle) => {
          context.globalAlpha = Math.max(0, particle.life);
          context.fillStyle = particle.color;
          context.beginPath();
          context.moveTo(particle.x, particle.y - particle.size);
          context.lineTo(particle.x + particle.size * 0.38, particle.y);
          context.lineTo(particle.x, particle.y + particle.size);
          context.lineTo(particle.x - particle.size * 0.38, particle.y);
          context.closePath();
          context.fill();
        });
        context.restore();
      }

      context.restore();
    }

    drawDockPlatforms(context) {
      const platforms = [
        { x: 55, y: 560, width: 210, tilt: -0.025 },
        { x: 875, y: 610, width: 250, tilt: 0.018 },
        { x: 570, y: 520, width: 150, tilt: -0.012 }
      ];

      platforms.forEach((platform, index) => {
        const bob = Math.sin(this.visualTime * 0.72 + index * 1.8) * 6;
        const y = platform.y + bob;

        context.save();
        context.translate(platform.x + platform.width * 0.5, y);
        context.rotate(platform.tilt);
        context.translate(-platform.width * 0.5, 0);

        context.fillStyle = "rgba(56, 88, 111, 0.16)";
        context.beginPath();
        context.ellipse(platform.width * 0.5, 58, platform.width * 0.46, 14, 0, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = this.level?.background?.platform ?? "#f4cf96";
        context.strokeStyle = "#38586f";
        context.lineWidth = 5;
        context.beginPath();
        context.roundRect(0, 0, platform.width, 42, 12);
        context.fill();
        context.stroke();

        context.fillStyle = "#b7865a";
        context.fillRect(18, 42, 18, 58);
        context.fillRect(platform.width - 36, 42, 18, 58);
        context.strokeStyle = "#38586f";
        context.lineWidth = 4;
        context.strokeRect(18, 42, 18, 58);
        context.strokeRect(platform.width - 36, 42, 18, 58);

        context.fillStyle = "#fff8d8";
        for (let post = 40; post < platform.width - 30; post += 58) {
          context.beginPath();
          context.arc(post, 13, 4, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
      });
    }

    drawHarpoonLauncher(context) {
      const dockBob = Math.sin(this.visualTime * 0.72 + 3.6) * 6;
      const originX = 645;
      const originY = 514 + dockBob;
      let barrelAngle = -0.12 + Math.sin(this.elapsed * 1.2) * 0.035;
      let endX = originX;
      let endY = originY - 210;

      if (this.harpoonAnimation) {
        const animation = this.harpoonAnimation;
        const progress = Math.min(animation.elapsed / animation.duration, 1);
        const launchEnd = 0.48;
        const strikeEnd = 0.62;
        const launchProgress = Math.min(progress / launchEnd, 1);
        const easeLaunch = 1 - Math.pow(1 - launchProgress, 3);

        if (progress <= launchEnd) {
          endX = originX + (animation.targetX - originX) * easeLaunch;
          endY = originY + (animation.targetY - originY) * easeLaunch;
        } else if (progress <= strikeEnd) {
          endX = animation.targetX;
          endY = animation.targetY;
          this.reelPulse = 0;
        } else {
          const retractProgress = (progress - strikeEnd) / (1 - strikeEnd);
          const easeRetract = retractProgress * retractProgress * (3 - 2 * retractProgress);
          endX = animation.targetX + (originX - animation.targetX) * easeRetract;
          endY = animation.targetY + (originY - animation.targetY) * easeRetract;
          this.reelPulse = 1;
        }

        barrelAngle = Math.atan2(endY - (originY - 56), endX - originX);
      }

      context.save();
      context.translate(originX, originY);

      context.fillStyle = "rgba(56, 88, 111, 0.16)";
      context.beginPath();
      context.ellipse(0, 86, 74, 14, 0, 0, Math.PI * 2);
      context.fill();

      context.strokeStyle = "#38586f";
      context.fillStyle = "#b7865a";
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(-42, 70);
      context.lineTo(-28, 18);
      context.lineTo(28, 18);
      context.lineTo(42, 70);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = "#f4cf96";
      context.beginPath();
      context.roundRect(-52, 56, 104, 24, 10);
      context.fill();
      context.stroke();

      context.save();
      context.translate(0, 24);
      context.rotate(this.reelPulse > 0 ? this.visualTime * 5 : this.visualTime * 0.7);
      context.strokeStyle = "#38586f";
      context.fillStyle = "#ffd978";
      context.lineWidth = 5;
      context.beginPath();
      context.arc(0, 0, 24, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.beginPath();
      context.moveTo(-19, 0);
      context.lineTo(19, 0);
      context.moveTo(0, -19);
      context.lineTo(0, 19);
      context.stroke();
      context.restore();

      context.save();
      context.rotate(barrelAngle);
      context.fillStyle = "#ff9e91";
      context.strokeStyle = "#38586f";
      context.lineWidth = 6;
      context.beginPath();
      context.roundRect(-8, -68, 76, 24, 10);
      context.fill();
      context.stroke();

      context.fillStyle = "#fffaf0";
      context.beginPath();
      context.moveTo(68, -62);
      context.lineTo(96, -44);
      context.lineTo(68, -50);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = "#38586f";
      context.beginPath();
      context.arc(-24, -56, 8, 0, Math.PI * 2);
      context.fill();
      context.restore();
      context.restore();

      context.save();
      context.strokeStyle = "#38586f";
      context.lineWidth = 7;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(originX + 55 * Math.cos(barrelAngle), originY - 55 * Math.sin(barrelAngle) - 56);
      context.quadraticCurveTo(
        originX + (endX - originX) * 0.35,
        originY + 90,
        endX,
        endY
      );
      context.stroke();

      context.translate(endX, endY);
      context.rotate(Math.atan2(endY - originY, endX - originX) + Math.PI);
      context.fillStyle = this.reelPulse > 0 ? "#ffd978" : "#ff9e91";
      context.strokeStyle = "#38586f";
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(-22, -12);
      context.lineTo(24, 0);
      context.lineTo(-22, 12);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();
    }

    loop(timestamp) {
      if (this.lastTimestamp === 0) {
        this.lastTimestamp = timestamp;
      }

      const deltaTime = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
      this.lastTimestamp = timestamp;

      this.update(deltaTime);
      this.draw();
      this.frameRequest = requestAnimationFrame((nextTimestamp) => this.loop(nextTimestamp));
    }

    destroy() {
      cancelAnimationFrame(this.frameRequest);
      this.resizeObserver.disconnect();
    }
  }

  const canvas = document.querySelector("#game-canvas");
  if (canvas) {
    window.HarpoonCarillon = new HarpoonCarillonGame(canvas);
  }
})();
