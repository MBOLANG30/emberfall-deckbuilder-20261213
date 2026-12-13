// Procedural canvas art: the volcanic trench, the diver-knight, every foe,
// and each card's illustration. No image files — all paths, gradients, glow.
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export function glowText(g, text, x, y, font, color, align = "center", glow = null) {
  g.save(); g.font = font; g.textAlign = align; g.textBaseline = "middle";
  if (glow) { g.shadowColor = glow; g.shadowBlur = 18; }
  g.fillStyle = color; g.fillText(text, x, y); g.restore();
}
const pseudo = (i, salt = 0) => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function drawBackground(g, W, H, t, mood = "combat") {
  const grad = g.createLinearGradient(0, 0, 0, H);
  if (mood === "boss") { grad.addColorStop(0, "#160a24"); grad.addColorStop(0.55, "#2a0f2e"); grad.addColorStop(1, "#3d0d08"); }
  else if (mood === "map") { grad.addColorStop(0, "#04222e"); grad.addColorStop(0.6, "#06303c"); grad.addColorStop(1, "#0a1a20"); }
  else { grad.addColorStop(0, "#052b3a"); grad.addColorStop(0.55, "#07384a"); grad.addColorStop(1, "#140f14"); }
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // god rays from the surface
  g.save(); g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 5; i++) {
    const x = 140 + i * 260 + Math.sin(t * 0.0002 + i) * 26;
    const ray = g.createLinearGradient(x, 0, x + 130, H);
    ray.addColorStop(0, "rgba(140,230,255,0.13)"); ray.addColorStop(1, "rgba(140,230,255,0)");
    g.fillStyle = ray; g.beginPath();
    g.moveTo(x, 0); g.lineTo(x + 74, 0); g.lineTo(x + 230, H); g.lineTo(x + 40, H);
    g.closePath(); g.fill();
  }
  // ember glow from the trench floor
  const ember = g.createRadialGradient(W / 2, H + 130, 60, W / 2, H + 130, 760);
  ember.addColorStop(0, "rgba(255,96,28,0.42)"); ember.addColorStop(0.5, "rgba(255,60,20,0.14)");
  ember.addColorStop(1, "rgba(255,60,20,0)");
  g.fillStyle = ember; g.fillRect(0, 0, W, H);
  g.restore();
  // distant volcano + ridge silhouettes
  g.fillStyle = "rgba(6,26,36,0.85)";
  g.beginPath(); g.moveTo(0, H * 0.78);
  g.lineTo(180, H * 0.52); g.lineTo(300, H * 0.66); g.lineTo(470, H * 0.44);
  g.lineTo(560, H * 0.58); g.lineTo(760, H * 0.5); g.lineTo(940, H * 0.68);
  g.lineTo(1090, H * 0.5); g.lineTo(W, H * 0.7); g.lineTo(W, H); g.lineTo(0, H);
  g.closePath(); g.fill();
  // lava seams on the ridge
  g.save(); g.strokeStyle = "rgba(255,122,40,0.75)"; g.lineWidth = 2.4;
  g.shadowColor = "#ff6a1e"; g.shadowBlur = 12;
  for (const [x1, y1, x2, y2] of [[470, 0.44, 520, 0.72], [180, 0.52, 220, 0.76], [1090, 0.5, 1040, 0.78], [760, 0.5, 800, 0.74]]) {
    g.beginPath(); g.moveTo(x1, H * y1);
    g.quadraticCurveTo((x1 + x2) / 2 + 18, H * ((y1 + y2) / 2), x2, H * y2); g.stroke();
  }
  g.restore();
  // coral + kelp foreground silhouettes
  for (let i = 0; i < 26; i++) {
    const x = pseudo(i, 3) * W, base = H - 6 - pseudo(i, 4) * 26;
    const hgt = 34 + pseudo(i, 5) * 92, sway = Math.sin(t * 0.0011 + i * 1.7) * 7;
    g.strokeStyle = i % 3 ? "rgba(8,44,52,0.95)" : "rgba(120,34,52,0.9)";
    g.lineWidth = 4 + pseudo(i, 6) * 4; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, base);
    g.quadraticCurveTo(x + sway, base - hgt * 0.6, x + sway * 1.7, base - hgt); g.stroke();
    if (i % 4 === 0) { // coral bulb
      g.fillStyle = "rgba(255,110,140,0.85)";
      g.beginPath(); g.arc(x + sway * 1.7, base - hgt, 5.5, 0, Math.PI * 2); g.fill();
    }
  }
  // rising bubbles + drifting embers
  for (let i = 0; i < 42; i++) {
    const speed = 0.012 + pseudo(i, 7) * 0.03;
    const y = H - ((pseudo(i, 8) * H + t * speed) % (H + 30));
    const x = pseudo(i, 9) * W + Math.sin(t * 0.001 + i) * 9;
    g.strokeStyle = "rgba(180,240,255,0.4)"; g.lineWidth = 1.2;
    g.beginPath(); g.arc(x, y, 1.6 + pseudo(i, 10) * 3.4, 0, Math.PI * 2); g.stroke();
  }
  g.save(); g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 30; i++) {
    const y = H - ((pseudo(i, 11) * H + t * (0.02 + pseudo(i, 12) * 0.035)) % (H * 0.75));
    const x = W * 0.16 + pseudo(i, 13) * W * 0.68 + Math.sin(t * 0.002 + i * 2) * 14;
    g.fillStyle = `rgba(255,${140 + Math.floor(pseudo(i, 14) * 80)},50,${0.35 + pseudo(i, 15) * 0.5})`;
    g.beginPath(); g.arc(x, y, 1.4 + pseudo(i, 16) * 2.2, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // vignette
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.5)");
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

export function drawPlayer(g, x, y, s, t, hurtFlash = 0) {
  const bob = Math.sin(t * 0.0022) * 5;
  g.save(); g.translate(x, y + bob); g.scale(s, s);
  // shadow
  g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath();
  g.ellipse(0, 104 - bob, 58, 13, 0, 0, Math.PI * 2); g.fill();
  // flowing ember cape
  const wave = Math.sin(t * 0.004) * 10;
  const cape = g.createLinearGradient(-70, -60, -10, 95);
  cape.addColorStop(0, "#ff8a3c"); cape.addColorStop(1, "#b62e12");
  g.fillStyle = cape; g.beginPath();
  g.moveTo(-14, -58); g.quadraticCurveTo(-86, -26 + wave, -74 + wave, 62);
  g.quadraticCurveTo(-44, 92, -12, 66); g.quadraticCurveTo(-26, 0, -14, -58);
  g.closePath(); g.fill();
  // legs / boots
  g.fillStyle = "#123c4a";
  rr(g, -30, 44, 22, 52, 9); g.fill(); rr(g, 8, 44, 22, 52, 9); g.fill();
  g.fillStyle = "#c98a2e"; rr(g, -34, 88, 28, 13, 6); g.fill(); rr(g, 6, 88, 28, 13, 6); g.fill();
  // torso armour
  const armour = g.createLinearGradient(-38, -62, 40, 52);
  armour.addColorStop(0, "#2e7f96"); armour.addColorStop(0.5, "#17586e"); armour.addColorStop(1, "#0c3547");
  g.fillStyle = armour; rr(g, -38, -62, 76, 112, 26); g.fill();
  g.strokeStyle = "rgba(255,205,120,0.85)"; g.lineWidth = 3; rr(g, -38, -62, 76, 112, 26); g.stroke();
  // glowing core
  g.save(); g.shadowColor = "#ff9a3c"; g.shadowBlur = 22;
  g.fillStyle = "#ffb35c"; g.beginPath(); g.arc(0, -14, 13, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ffe3ae"; g.beginPath(); g.arc(0, -14, 6.5, 0, Math.PI * 2); g.fill(); g.restore();
  // belt + skirt plates
  g.fillStyle = "#c98a2e"; rr(g, -38, 30, 76, 13, 5); g.fill();
  g.fillStyle = "#17586e";
  for (let i = -1; i <= 1; i++) { rr(g, i * 25 - 11, 42, 22, 26, 6); g.fill(); }
  // shield arm (left)
  const shield = g.createLinearGradient(-86, -46, -40, 44);
  shield.addColorStop(0, "#e8a83e"); shield.addColorStop(1, "#9a5b16");
  g.fillStyle = shield; g.beginPath();
  g.moveTo(-52, -48); g.quadraticCurveTo(-92, -40, -90, 6);
  g.quadraticCurveTo(-88, 44, -58, 58); g.quadraticCurveTo(-40, 40, -40, -6);
  g.quadraticCurveTo(-40, -40, -52, -48); g.closePath(); g.fill();
  g.strokeStyle = "#ffe0a0"; g.lineWidth = 3; g.stroke();
  g.fillStyle = "#7a3c10"; g.beginPath(); g.arc(-63, 2, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ffd98a"; g.font = "bold 17px Georgia"; g.textAlign = "center";
  g.fillText("♛", -63, 8);
  // trident arm (right)
  g.strokeStyle = "#17586e"; g.lineWidth = 17; g.lineCap = "round";
  g.beginPath(); g.moveTo(34, -38); g.lineTo(64, 4); g.stroke();
  g.strokeStyle = "#d9b26a"; g.lineWidth = 6;
  g.beginPath(); g.moveTo(58, 66); g.lineTo(84, -104); g.stroke();
  g.strokeStyle = "#ffe0a0"; g.lineWidth = 5;
  for (const dx of [-15, 0, 15]) {
    g.beginPath(); g.moveTo(84 + dx * 0.55, -84);
    g.quadraticCurveTo(84 + dx, -108, 84 + dx * 1.15, -128); g.stroke();
  }
  g.save(); g.shadowColor = "#6ee7ff"; g.shadowBlur = 18;
  g.fillStyle = "#aef3ff"; g.beginPath(); g.arc(84, -92, 6, 0, Math.PI * 2); g.fill(); g.restore();
  // diving helmet
  const helm = g.createRadialGradient(-12, -108, 8, 0, -88, 52);
  helm.addColorStop(0, "#ffe6b0"); helm.addColorStop(0.55, "#d99a35"); helm.addColorStop(1, "#8a5514");
  g.fillStyle = helm; g.beginPath(); g.arc(0, -88, 44, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#fff0c8"; g.lineWidth = 3; g.stroke();
  // porthole visor
  const visor = g.createRadialGradient(-6, -96, 4, 2, -88, 30);
  visor.addColorStop(0, "#bffbff"); visor.addColorStop(0.5, "#1d7f96"); visor.addColorStop(1, "#062a3a");
  g.fillStyle = visor; g.beginPath(); g.arc(2, -88, 27, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#7a4c10"; g.lineWidth = 5; g.stroke();
  g.fillStyle = "rgba(255,255,255,0.75)"; g.beginPath();
  g.ellipse(-8, -102, 10, 5, -0.6, 0, Math.PI * 2); g.fill();
  // eyes in the visor
  g.fillStyle = "#ffe9b0";
  g.beginPath(); g.arc(-6, -86, 3.4, 0, Math.PI * 2); g.arc(12, -86, 3.4, 0, Math.PI * 2); g.fill();
  // helmet lamp + plume
  g.save(); g.shadowColor = "#ffd98a"; g.shadowBlur = 20;
  g.fillStyle = "#ffe9b0"; g.beginPath(); g.arc(0, -134, 7, 0, Math.PI * 2); g.fill(); g.restore();
  g.fillStyle = "#ff6a2a"; g.beginPath();
  g.moveTo(-4, -130); g.quadraticCurveTo(-38, -142 + wave * 0.4, -52, -112);
  g.quadraticCurveTo(-26, -118, -8, -116); g.closePath(); g.fill();
  if (hurtFlash > 0) {
    g.globalAlpha = Math.min(0.55, hurtFlash);
    g.fillStyle = "#ff2a1a"; g.beginPath(); g.arc(0, -20, 92, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  }
  g.restore();
}

function eyePair(g, x, y, gap, r, color) {
  g.save(); g.shadowColor = color; g.shadowBlur = 14; g.fillStyle = color;
  g.beginPath(); g.arc(x - gap, y, r, 0, Math.PI * 2); g.arc(x + gap, y, r, 0, Math.PI * 2); g.fill();
  g.restore();
}
export function drawEnemy(g, art, hue, x, y, s, t, flash = 0) {
  const bob = Math.sin(t * 0.002 + x * 0.01) * 6;
  g.save(); g.translate(x, y + bob); g.scale(s, s);
  g.fillStyle = "rgba(0,0,0,0.42)"; g.beginPath();
  g.ellipse(0, 96 - bob, 66, 14, 0, 0, Math.PI * 2); g.fill();
  const body = (l1, l2) => {
    const gr = g.createLinearGradient(-70, -80, 70, 80);
    gr.addColorStop(0, `hsl(${hue} 72% ${l1}%)`); gr.addColorStop(1, `hsl(${hue} 78% ${l2}%)`);
    return gr;
  };
  if (art === "crab") {
    g.strokeStyle = `hsl(${hue} 70% 34%)`; g.lineWidth = 9; g.lineCap = "round";
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(side * 44, 18 + i * 16);
      g.quadraticCurveTo(side * 88, 30 + i * 18, side * 96, 74 + i * 8); g.stroke();
    }
    g.fillStyle = body(52, 30); g.beginPath(); g.ellipse(0, 8, 66, 46, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(255,220,170,0.7)"; g.lineWidth = 3; g.stroke();
    for (const side of [-1, 1]) { // claws
      g.fillStyle = body(58, 34); g.beginPath();
      g.ellipse(side * 82, -38, 30, 22, side * 0.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#2a0d08"; g.beginPath();
      g.moveTo(side * 62, -52); g.lineTo(side * 108, -66); g.lineTo(side * 88, -34); g.closePath(); g.fill();
      g.save(); g.shadowColor = "#ff7a2a"; g.shadowBlur = 16;
      g.fillStyle = "#ffb35c"; g.beginPath(); g.arc(side * 82, -40, 7, 0, Math.PI * 2); g.fill(); g.restore();
    }
    eyePair(g, 0, -22, 17, 6, "#ffe28a");
    g.strokeStyle = "#3a1408"; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 16, 22, 0.25, Math.PI - 0.25); g.stroke();
  } else if (art === "jelly") {
    g.save(); g.globalAlpha = 0.92;
    const dome = g.createRadialGradient(-18, -52, 8, 0, -18, 82);
    dome.addColorStop(0, "rgba(255,205,240,0.95)"); dome.addColorStop(0.6, `hsla(${hue} 85% 68% / 0.85)`);
    dome.addColorStop(1, `hsla(${hue} 85% 42% / 0.75)`);
    g.fillStyle = dome; g.beginPath();
    g.arc(0, -6, 62, Math.PI, 0); g.quadraticCurveTo(62, 26, 34, 20);
    g.quadraticCurveTo(16, 34, 0, 20); g.quadraticCurveTo(-16, 34, -34, 20);
    g.quadraticCurveTo(-62, 26, -62, -6); g.closePath(); g.fill(); g.restore();
    g.strokeStyle = `hsla(${hue} 90% 78% / 0.9)`; g.lineWidth = 5; g.lineCap = "round";
    for (let i = -3; i <= 3; i++) {
      const sway = Math.sin(t * 0.004 + i * 1.3) * 12;
      g.beginPath(); g.moveTo(i * 16, 18);
      g.quadraticCurveTo(i * 16 + sway, 58, i * 13 - sway, 96); g.stroke();
    }
    eyePair(g, 0, -26, 18, 6.5, "#ffffff");
    g.fillStyle = "rgba(255,255,255,0.5)";
    g.beginPath(); g.ellipse(-26, -48, 16, 8, -0.6, 0, Math.PI * 2); g.fill();
  } else if (art === "eel") {
    g.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      g.strokeStyle = `hsl(${hue} 85% ${44 - i * 7}%)`; g.lineWidth = 30 - i * 7;
      g.beginPath(); g.moveTo(-86, 58 - i * 6);
      g.bezierCurveTo(-30, -34 + Math.sin(t * 0.005) * 12, 34, 52, 66, -34); g.stroke();
    }
    g.fillStyle = body(58, 36); g.beginPath(); g.ellipse(70, -42, 30, 22, -0.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff"; for (let i = 0; i < 4; i++) {
      g.beginPath(); g.moveTo(78 + i * 6, -26); g.lineTo(82 + i * 6, -14); g.lineTo(86 + i * 6, -26); g.fill();
    }
    eyePair(g, 66, -50, 10, 5, "#fff7ae");
    g.save(); g.strokeStyle = "#fff36b"; g.lineWidth = 3; g.shadowColor = "#ffe93c"; g.shadowBlur = 14;
    for (let i = 0; i < 4; i++) {
      const bx = -50 + i * 34, by = 6 + Math.sin(t * 0.006 + i * 2) * 16;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 9, by + 13); g.lineTo(bx + 1, by + 14);
      g.lineTo(bx + 11, by + 28); g.stroke();
    }
    g.restore();
  } else if (art === "angler") {
    g.fillStyle = body(40, 20); g.beginPath();
    g.ellipse(0, 6, 74, 58, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(220,200,255,0.6)"; g.lineWidth = 3; g.stroke();
    // tail + fins
    g.fillStyle = body(34, 18); g.beginPath();
    g.moveTo(64, 0); g.lineTo(112, -42); g.lineTo(104, 6); g.lineTo(114, 48); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-6, -52); g.quadraticCurveTo(22, -92, 52, -56); g.closePath(); g.fill();
    // huge jaw with teeth
    g.fillStyle = "#160a24"; g.beginPath(); g.ellipse(-34, 26, 42, 26, 0.15, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#f4ecd8";
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.moveTo(-68 + i * 13, 8); g.lineTo(-62 + i * 13, 30); g.lineTo(-56 + i * 13, 8); g.fill();
      g.beginPath(); g.moveTo(-66 + i * 13, 46); g.lineTo(-60 + i * 13, 26); g.lineTo(-54 + i * 13, 46); g.fill();
    }
    eyePair(g, -28, -30, 15, 6, "#ffd76e");
    // lantern lure
    g.strokeStyle = "#cbb8ff"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(-6, -56); g.quadraticCurveTo(-52, -96, -84, -72); g.stroke();
    g.save(); g.shadowColor = "#ffe98a"; g.shadowBlur = 34;
    g.fillStyle = "#fff3b0"; g.beginPath(); g.arc(-88, -68, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fffbe0"; g.beginPath(); g.arc(-88, -68, 6, 0, Math.PI * 2); g.fill(); g.restore();
  } else if (art === "urchin") {
    g.strokeStyle = `hsl(${hue} 60% 26%)`; g.lineWidth = 6; g.lineCap = "round";
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, len = 78 + pseudo(i, 21) * 30;
      g.beginPath(); g.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke();
    }
    g.fillStyle = body(34, 16); g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(230,210,255,0.75)"; g.lineWidth = 3; g.stroke();
    g.save(); g.shadowColor = "#c792ff"; g.shadowBlur = 18;
    g.fillStyle = "#e3c8ff"; g.beginPath(); g.arc(0, -4, 15, 0, Math.PI * 2); g.fill(); g.restore();
    eyePair(g, 0, 24, 16, 5, "#ff9ecf");
  } else if (art === "shark") {
    const gr = g.createLinearGradient(0, -60, 0, 60);
    gr.addColorStop(0, `hsl(${hue} 45% 46%)`); gr.addColorStop(0.62, `hsl(${hue} 40% 34%)`);
    gr.addColorStop(1, "#e8e2d2");
    g.fillStyle = gr; g.beginPath();
    g.moveTo(-104, 2); g.quadraticCurveTo(-50, -52, 34, -40);
    g.quadraticCurveTo(96, -30, 108, 2); g.quadraticCurveTo(96, 36, 30, 46);
    g.quadraticCurveTo(-52, 54, -104, 2); g.closePath(); g.fill();
    g.fillStyle = `hsl(${hue} 45% 38%)`;
    g.beginPath(); g.moveTo(6, -42); g.quadraticCurveTo(26, -92, 56, -40); g.closePath(); g.fill(); // dorsal
    g.beginPath(); g.moveTo(92, -6); g.lineTo(132, -52); g.lineTo(124, 0); g.lineTo(134, 44); g.closePath(); g.fill(); // tail
    g.beginPath(); g.moveTo(-16, 40); g.quadraticCurveTo(6, 84, 40, 46); g.closePath(); g.fill(); // fin
    // ash scars glowing
    g.save(); g.strokeStyle = "#ff8a3c"; g.lineWidth = 3.4; g.shadowColor = "#ff6a1e"; g.shadowBlur = 12;
    for (const [x1, y1, x2, y2] of [[-30, -30, -6, -4], [22, -34, 44, -10], [-58, -12, -40, 12]]) {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    g.restore();
    g.fillStyle = "#2a1214"; g.beginPath(); g.ellipse(-78, 18, 30, 15, 0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff";
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(-100 + i * 11, 8); g.lineTo(-95 + i * 11, 24); g.lineTo(-90 + i * 11, 8); g.fill();
    }
    eyePair(g, -66, -16, 11, 5.5, "#ffb35c");
  } else if (art === "golem") {
    g.fillStyle = body(36, 18);
    rr(g, -58, -52, 116, 118, 20); g.fill();
    g.strokeStyle = "rgba(255,190,130,0.65)"; g.lineWidth = 3; rr(g, -58, -52, 116, 118, 20); g.stroke();
    rr(g, -38, -104, 76, 58, 14); g.fill(); g.strokeRect(-38, -104, 76, 58);
    for (const side of [-1, 1]) { // arms
      g.fillStyle = body(32, 16); rr(g, side * 58 - (side < 0 ? 34 : 0), -44, 34, 104, 15); g.fill();
      g.beginPath(); g.arc(side * 76, 70, 24, 0, Math.PI * 2); g.fill();
      rr(g, side * 34 - 16, 62, 32, 42, 9); g.fill(); // legs
    }
    // lava cracks + core
    g.save(); g.strokeStyle = "#ff7a2a"; g.lineWidth = 4; g.shadowColor = "#ff6a1e"; g.shadowBlur = 16;
    g.beginPath(); g.moveTo(-40, -30); g.lineTo(-12, 2); g.lineTo(-30, 40); g.stroke();
    g.beginPath(); g.moveTo(42, -38); g.lineTo(18, -2); g.lineTo(38, 34); g.stroke();
    g.fillStyle = "#ffb35c"; g.beginPath(); g.arc(0, 6, 17, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffe9b0"; g.beginPath(); g.arc(0, 6, 8, 0, Math.PI * 2); g.fill(); g.restore();
    eyePair(g, 0, -78, 16, 6, "#ffb35c");
    g.strokeStyle = "#1c0d08"; g.lineWidth = 5;
    g.beginPath(); g.moveTo(-20, -56); g.lineTo(20, -56); g.stroke();
  } else if (art === "siren") {
    // tail
    const tail = g.createLinearGradient(0, 0, 0, 110);
    tail.addColorStop(0, `hsl(${hue} 75% 52%)`); tail.addColorStop(1, `hsl(${hue} 85% 30%)`);
    g.fillStyle = tail; g.beginPath();
    g.moveTo(-24, 6); g.quadraticCurveTo(-40, 66, -6, 88);
    g.quadraticCurveTo(-44, 96, -52, 118); g.quadraticCurveTo(-16, 112, 0, 96);
    g.quadraticCurveTo(18, 114, 52, 118); g.quadraticCurveTo(42, 94, 8, 86);
    g.quadraticCurveTo(38, 60, 24, 6); g.closePath(); g.fill();
    g.fillStyle = "rgba(255,220,235,0.9)"; rr(g, -25, -58, 50, 72, 22); g.fill(); // torso
    g.fillStyle = `hsl(${hue} 80% 46%)`; // hair
    g.beginPath(); g.arc(0, -82, 34, Math.PI * 0.95, Math.PI * 2.05);
    g.quadraticCurveTo(46, -30 + Math.sin(t * 0.004) * 6, 30, 4);
    g.quadraticCurveTo(12, -26, 0, -30); g.quadraticCurveTo(-14, -26, -30, 4);
    g.quadraticCurveTo(-46, -30, -34, -82); g.closePath(); g.fill();
    g.fillStyle = "#ffe3d6"; g.beginPath(); g.arc(0, -80, 25, 0, Math.PI * 2); g.fill();
    eyePair(g, 0, -82, 9, 4, "#ff4d6d");
    g.strokeStyle = "#a33"; g.lineWidth = 3;
    g.beginPath(); g.arc(0, -66, 8, 0.2, Math.PI - 0.2); g.stroke();
    // ember notes
    g.save(); g.shadowColor = "#ffb35c"; g.shadowBlur = 16; g.fillStyle = "#ffd98a";
    g.font = "bold 26px Georgia"; g.textAlign = "center";
    g.fillText("♪", -58, -64 + Math.sin(t * 0.005) * 7);
    g.fillText("♫", 60, -92 + Math.cos(t * 0.004) * 7); g.restore();
    g.strokeStyle = "rgba(255,227,214,0.95)"; g.lineWidth = 12; g.lineCap = "round";
    g.beginPath(); g.moveTo(-24, -44); g.quadraticCurveTo(-58, -24, -64, 8); g.stroke();
    g.beginPath(); g.moveTo(24, -44); g.quadraticCurveTo(58, -24, 64, 8); g.stroke();
  } else { // kraken boss
    // tentacles
    g.lineCap = "round";
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const sway = Math.sin(t * 0.0035 + i * 1.4) * 16;
      g.strokeStyle = `hsl(${hue} 68% ${30 + Math.abs(i) * 3}%)`; g.lineWidth = 21 - Math.abs(i) * 2;
      g.beginPath(); g.moveTo(i * 26, 34);
      g.bezierCurveTo(i * 52, 78, i * 62 + sway, 30, i * 56 + sway, -34 - Math.abs(i) * 6);
      g.stroke();
      g.fillStyle = "rgba(255,205,220,0.85)";
      g.beginPath(); g.arc(i * 56 + sway, -40 - Math.abs(i) * 6, 7, 0, Math.PI * 2); g.fill();
    }
    const mantle = g.createRadialGradient(-24, -86, 14, 0, -26, 118);
    mantle.addColorStop(0, `hsl(${hue} 78% 58%)`); mantle.addColorStop(1, `hsl(${hue} 80% 26%)`);
    g.fillStyle = mantle; g.beginPath();
    g.moveTo(-72, 44); g.quadraticCurveTo(-84, -78, -30, -122);
    g.quadraticCurveTo(0, -142, 32, -122); g.quadraticCurveTo(84, -78, 72, 44);
    g.quadraticCurveTo(36, 64, 0, 50); g.quadraticCurveTo(-36, 64, -72, 44);
    g.closePath(); g.fill();
    g.strokeStyle = "rgba(255,205,220,0.65)"; g.lineWidth = 3; g.stroke();
    // spots
    g.fillStyle = "rgba(255,180,200,0.5)";
    for (let i = 0; i < 9; i++) {
      g.beginPath(); g.arc(-52 + pseudo(i, 31) * 104, -104 + pseudo(i, 32) * 96, 4 + pseudo(i, 33) * 6, 0, Math.PI * 2); g.fill();
    }
    eyePair(g, 0, -52, 27, 10, "#ffe28a");
    g.fillStyle = "#20060f";
    g.beginPath(); g.ellipse(-27, -52, 4, 9, 0, 0, Math.PI * 2);
    g.ellipse(27, -52, 4, 9, 0, 0, Math.PI * 2); g.fill();
    // beak mouth
    g.fillStyle = "#2a0816"; g.beginPath(); g.ellipse(0, 8, 30, 19, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#f4ecd8";
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(-24 + i * 12, -6); g.lineTo(-18 + i * 12, 12); g.lineTo(-12 + i * 12, -6); g.fill();
    }
    // THE SUNKEN CROWN, tilted on its head
    g.save(); g.translate(16, -138); g.rotate(0.22 + Math.sin(t * 0.002) * 0.03);
    g.shadowColor = "#ffd54f"; g.shadowBlur = 26;
    const gold = g.createLinearGradient(0, -34, 0, 12);
    gold.addColorStop(0, "#ffe98a"); gold.addColorStop(1, "#c98a2e");
    g.fillStyle = gold; g.beginPath();
    g.moveTo(-44, 12); g.lineTo(-44, -18); g.lineTo(-24, 2); g.lineTo(-12, -34);
    g.lineTo(0, -4); g.lineTo(14, -38); g.lineTo(24, 0); g.lineTo(42, -20); g.lineTo(42, 12);
    g.closePath(); g.fill(); g.restore();
    g.fillStyle = "#ff4d6d"; g.beginPath(); g.arc(16, -132, 6, 0, Math.PI * 2); g.fill();
  }
  if (flash > 0) {
    g.globalAlpha = Math.min(0.6, flash);
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(0, -16, 86, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  }
  g.restore();
}

const CARD_GLYPHS = {
  trident: "♆", wave: "≈", flame: "♨", spike: "✦", fang: "⌄", steam: "☁",
  harpoon: "➶", shell: "◎", pearl: "●", wind: "≋", nova: "✺", reef: "♜",
  heart: "♥", engine: "⚙", storm: "☄", grasp: "✋", kelp: "❧", siphon: "↺",
  crown: "♛", maw: "◉", plume: "🪶", obsidian: "◆", bell: "♪", coin: "◍", veil: "☾",
};
export function drawCardArt(g, art, hue, x, y, w, h, t) {
  g.save(); rr(g, x, y, w, h, 9); g.clip();
  const grad = g.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, `hsl(${hue} 78% 44%)`);
  grad.addColorStop(0.55, `hsl(${hue + 24} 82% 30%)`);
  grad.addColorStop(1, `hsl(${hue + 48} 85% 16%)`);
  g.fillStyle = grad; g.fillRect(x, y, w, h);
  // rays
  g.save(); g.translate(x + w / 2, y + h * 0.58); g.globalAlpha = 0.2; g.fillStyle = "#ffffff";
  for (let i = 0; i < 12; i++) {
    g.rotate(Math.PI / 6);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.72, -9); g.lineTo(w * 0.72, 9); g.closePath(); g.fill();
  }
  g.restore();
  // bubbles
  g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const bx = x + 12 + pseudo(i, hue) * (w - 24);
    const by = y + h - ((pseudo(i, hue + 1) * h + t * 0.014) % h);
    g.beginPath(); g.arc(bx, by, 2 + pseudo(i, hue + 2) * 4, 0, Math.PI * 2); g.stroke();
  }
  // big glyph with glow + shadow copy
  const glyph = CARD_GLYPHS[art] || "✦";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `${Math.floor(h * 0.78)}px Georgia, serif`;
  g.fillStyle = "rgba(0,0,0,0.4)";
  g.fillText(glyph, x + w / 2 + 3, y + h / 2 + 5);
  g.save(); g.shadowColor = `hsl(${hue} 100% 72%)`; g.shadowBlur = 20;
  g.fillStyle = "#fff7e0"; g.fillText(glyph, x + w / 2, y + h / 2); g.restore();
  // floor silhouette
  g.fillStyle = "rgba(2,18,26,0.55)"; g.beginPath();
  g.moveTo(x, y + h); g.lineTo(x, y + h * 0.82);
  g.quadraticCurveTo(x + w * 0.3, y + h * 0.68, x + w * 0.55, y + h * 0.84);
  g.quadraticCurveTo(x + w * 0.8, y + h * 0.72, x + w, y + h * 0.86);
  g.lineTo(x + w, y + h); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1.4; rr(g, x, y, w, h, 9); g.stroke();
}
