export const themes = {
  dark: {
    bg: "#04080f",
    bgAlt: "#080f1e",
    surface: "#0b1220",
    card: "#0f1829",
    cardHover: "#131f34",
    border: "#1a2740",
    borderHi: "#243451",
    text: "#e4ecf7",
    textSec: "#8fa8cc",
    textMut: "#4a6080",
    accent: "#4f8ef7",
    accentLo: "rgba(79,142,247,0.12)",
    accentGlow: "rgba(79,142,247,0.25)",
    violet: "#9b6dff",
    violetLo: "rgba(155,109,255,0.1)",
    teal: "#34d3a0",
    tealLo: "rgba(52,211,160,0.1)",
    success: "#22d17a",
    successLo: "rgba(34,209,122,0.1)",
    danger: "#f0506e",
    dangerLo: "rgba(240,80,110,0.12)",
    warning: "#f5a623",
    grad: "linear-gradient(135deg, #4f8ef7 0%, #9b6dff 100%)",
    gradSoft: "linear-gradient(135deg, rgba(79,142,247,0.15) 0%, rgba(155,109,255,0.15) 100%)",
    gradText: "linear-gradient(135deg, #6ba8ff 0%, #b899ff 100%)",
    shadow: "0 24px 64px rgba(0,0,0,0.5)",
    shadowSm: "0 8px 32px rgba(0,0,0,0.35)",
    glass: "rgba(11,18,32,0.8)",
    glassLight: "rgba(15,24,41,0.6)",
    navBg: "rgba(4,8,15,0.85)",
  },
  light: {
    bg: "#f6f8fc",
    bgAlt: "#eef1f8",
    surface: "#ffffff",
    card: "#ffffff",
    cardHover: "#f9fbff",
    border: "#dde6f3",
    borderHi: "#c8d8ee",
    text: "#0d1a2e",
    textSec: "#4a6080",
    textMut: "#8fa8cc",
    accent: "#2563eb",
    accentLo: "rgba(37,99,235,0.08)",
    accentGlow: "rgba(37,99,235,0.18)",
    violet: "#7c3aed",
    violetLo: "rgba(124,58,237,0.07)",
    teal: "#0d9488",
    tealLo: "rgba(13,148,136,0.08)",
    success: "#059669",
    successLo: "rgba(5,150,105,0.08)",
    danger: "#dc2626",
    dangerLo: "rgba(220,38,38,0.08)",
    warning: "#d97706",
    grad: "linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)",
    gradSoft: "linear-gradient(135deg, rgba(37,99,235,0.08) 0%, rgba(124,58,237,0.08) 100%)",
    gradText: "linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)",
    shadow: "0 24px 64px rgba(0,0,0,0.1)",
    shadowSm: "0 8px 32px rgba(0,0,0,0.07)",
    glass: "rgba(255,255,255,0.85)",
    glassLight: "rgba(255,255,255,0.6)",
    navBg: "rgba(246,248,252,0.88)",
  },
};

const toCssVariableName = (key) =>
  `--dm-${key.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`)}`;

export function getTheme(mode) {
  return themes[mode] ?? themes.dark;
}

export function applyThemeToDocument(mode) {
  if (typeof document === "undefined") {
    return;
  }

  const root = document.documentElement;
  const theme = getTheme(mode);

  Object.entries(theme).forEach(([key, value]) => {
    root.style.setProperty(toCssVariableName(key), value);
  });

  root.dataset.documintTheme = mode;
  root.style.colorScheme = mode;
}
