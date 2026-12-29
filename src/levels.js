(function () {
  "use strict";

  const bells = Object.freeze({
    1: Object.freeze({
      id: 1,
      name: "Coral Bell",
      note: "C4",
      frequency: 261.63,
      color: "#ff9e91",
      accent: "#df7468"
    }),
    3: Object.freeze({
      id: 3,
      name: "Sky Bell",
      note: "E4",
      frequency: 329.63,
      color: "#a9d8ef",
      accent: "#78b9d8"
    }),
    5: Object.freeze({
      id: 5,
      name: "Sun Bell",
      note: "G4",
      frequency: 392,
      color: "#ffd978",
      accent: "#d8aa4f"
    })
  });

  const levels = Object.freeze({
    1: Object.freeze({
      id: 1,
      name: "Dawn Sequence",
      sequence: Object.freeze([1, 3, 5]),
      background: Object.freeze({
        top: "#dff3ff",
        middle: "#b7def1",
        lower: "#91c9df",
        horizon: "#74aec4",
        cloud: "#fdfefe",
        platform: "#f4cf96"
      })
    }),
    2: Object.freeze({
      id: 2,
      name: "Drift Sequence",
      sequence: Object.freeze([3, 1, 5]),
      background: Object.freeze({
        top: "#bfc5ed",
        middle: "#efb1c8",
        lower: "#f6cf9f",
        horizon: "#df9b91",
        cloud: "#fff5ea",
        platform: "#e7b884"
      })
    })
  });

  window.HarpoonCarillonLevels = Object.freeze({
    bells,
    levels,
    getLevel(levelId) {
      return levels[levelId] ?? null;
    },
    getBell(bellId) {
      return bells[bellId] ?? null;
    }
  });
})();
