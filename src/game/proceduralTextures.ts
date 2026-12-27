import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D context for procedural texture');
  }
  return [canvas, ctx];
}

export function createRadialTexture(innerColor: string, outerColor: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createSnowGroundTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#dde9f7';
  ctx.fillRect(0, 0, 512, 512);

  // Layered wind-swept snow drifts with cool moonlit troughs and bright ridges
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 28 + Math.random() * 84;
    const ry = 18 + Math.random() * 48;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    if (Math.random() > 0.45) {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
      grad.addColorStop(0, 'rgba(155, 185, 222, 0.34)');
      grad.addColorStop(1, 'rgba(155, 185, 222, 0)');
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle fine granular powder variation
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle =
      Math.random() > 0.5
        ? 'rgba(255, 255, 255, 0.35)'
        : 'rgba(140, 172, 210, 0.18)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp crystalline diamond glints catching moonlight
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = Math.random() > 0.85 ? 2.5 : 1.5;
    ctx.fillStyle =
      Math.random() > 0.3 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(186, 230, 253, 0.85)';
    ctx.fillRect(x, y, s, s);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

export function createCobbleRoadTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Deep snowy-slate mortar bed
  ctx.fillStyle = '#2c3a4f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle frosted snow base tucked into mortar joints
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = 'rgba(210, 228, 248, 0.16)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 6, 3);
  }

  const rows = 10;
  const cols = 5;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let col = -1; col <= cols; col++) {
      const jitterX = (Math.random() - 0.5) * 3;
      const x = col * cw + offset + 5 + jitterX;
      const y = r * rh + 5;
      const w = cw - 10;
      const h = rh - 10;

      // Rich European granite tone variation (cool slate + subtle warm stone)
      const baseLum = 78 + Math.floor(Math.random() * 34);
      const warmShift = Math.random() > 0.65 ? 8 : 0;
      const sr = baseLum + warmShift;
      const sg = baseLum + 8 + Math.floor(warmShift * 0.4);
      const sb = baseLum + 20;

      // Dark bottom shadow rim inside mortar
      ctx.fillStyle = 'rgba(12, 18, 30, 0.65)';
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 3, w, h, 9);
      ctx.fill();

      // Beveled stone body gradient
      const sgGrad = ctx.createLinearGradient(x, y, x, y + h);
      sgGrad.addColorStop(0, `rgb(${Math.min(220, sr + 28)}, ${Math.min(225, sg + 28)}, ${Math.min(235, sb + 26)})`);
      sgGrad.addColorStop(0.55, `rgb(${sr}, ${sg}, ${sb})`);
      sgGrad.addColorStop(1, `rgb(${Math.max(20, sr - 22)}, ${Math.max(25, sg - 22)}, ${Math.max(30, sb - 18)})`);
      ctx.fillStyle = sgGrad;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 9);
      ctx.fill();

      // Wet moonlit specular glint across stone crown
      ctx.fillStyle = `rgba(225, 240, 255, ${0.08 + Math.random() * 0.14})`;
      ctx.beginPath();
      ctx.roundRect(x + 6, y + 4, w - 12, h * 0.34, 6);
      ctx.fill();

      // Subtle powdery snow rim clinging to stone edges
      if (Math.random() > 0.5) {
        ctx.fillStyle = 'rgba(232, 244, 255, 0.42)';
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 1, w - 14, 5, 3);
        ctx.fill();
      }
    }
  }

  // Snow-dusted curbs along left & right edges of the street
  const curbL = ctx.createLinearGradient(0, 0, 48, 0);
  curbL.addColorStop(0, 'rgba(225, 238, 255, 0.58)');
  curbL.addColorStop(1, 'rgba(225, 238, 255, 0)');
  ctx.fillStyle = curbL;
  ctx.fillRect(0, 0, 48, 512);

  const curbR = ctx.createLinearGradient(512, 0, 464, 0);
  curbR.addColorStop(0, 'rgba(225, 238, 255, 0.58)');
  curbR.addColorStop(1, 'rgba(225, 238, 255, 0)');
  ctx.fillStyle = curbR;
  ctx.fillRect(464, 0, 48, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

export function createBrickFacadeTexture(baseHex: string, mortarHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 512, 512);

  const base = new THREE.Color(baseHex);
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  const rows = 14;
  const cols = 6;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset + 3;
      const y = r * rh + 3;
      const w = cw - 6;
      const h = rh - 6;
      const jitter = Math.floor((Math.random() - 0.5) * 34);
      const redShift = Math.floor((Math.random() - 0.5) * 14);
      const rr = Math.max(18, Math.min(245, br + jitter + redShift));
      const rg = Math.max(18, Math.min(245, bg + jitter));
      const rb = Math.max(18, Math.min(245, bb + jitter));

      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, `rgb(${Math.min(250, rr + 14)}, ${Math.min(250, rg + 12)}, ${Math.min(250, rb + 10)})`);
      grad.addColorStop(1, `rgb(${Math.max(10, rr - 18)}, ${Math.max(10, rg - 18)}, ${Math.max(10, rb - 16)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 3);
      ctx.fill();

      // Subtle frost highlight along upper brick edge
      if (Math.random() > 0.72) {
        ctx.fillStyle = 'rgba(240, 248, 255, 0.18)';
        ctx.fillRect(x + 2, y + 1, w - 4, 3);
      }
    }
  }

  // Soft vertical atmospheric grime/shading for realism
  const vShade = ctx.createLinearGradient(0, 0, 0, 512);
  vShade.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  vShade.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  vShade.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = vShade;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export function createAwningTexture(stripeColor: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeColor : '#f8fafc';
    ctx.fillRect(i * sw, 0, sw, 128);
    // Subtle fabric fold shadow
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(i * sw, 0, 3, 128);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, 128);
  shade.addColorStop(0, 'rgba(255,255,255,0.12)');
  shade.addColorStop(0.8, 'rgba(0,0,0,0.15)');
  shade.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createSockKnitTexture(
  primaryHex: string,
  stripeHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal festive knitted stripes
  const bands: Array<[number, number, string]> = [
    [32, 28, stripeHex],
    [72, 16, accentHex],
    [108, 32, stripeHex],
    [152, 16, accentHex],
    [188, 36, stripeHex],
  ];
  for (const [y, h, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(0, y, 256, h);
  }

  // Crisp knit stitch V pattern
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 12) {
    for (let x = 0; x < 256; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6, y + 9);
      ctx.lineTo(x + 12, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createBossChassisTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Bright brushed stainless steel armor gradient so the boss reads clearly against the night sky
  const metalGrad = ctx.createLinearGradient(0, 0, 512, 512);
  metalGrad.addColorStop(0, '#c8d6e5');
  metalGrad.addColorStop(0.38, '#9ab0c7');
  metalGrad.addColorStop(0.7, '#7e95ad');
  metalGrad.addColorStop(1, '#aebfce');
  ctx.fillStyle = metalGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine brushed horizontal grain
  for (let y = 0; y < 512; y += 2) {
    const a = 0.03 + Math.random() * 0.06;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(15,23,42,${a})`;
    ctx.fillRect(0, y, 512, 1);
  }

  // Deep recessed armor panel seams with light bevel highlight
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.beginPath();
  ctx.moveTo(18, 256);
  ctx.lineTo(494, 256);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 260);
  ctx.lineTo(490, 260);
  ctx.stroke();

  // Crimson racing / industrial caution accent band
  ctx.fillStyle = '#be123c';
  ctx.fillRect(20, 224, 472, 20);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAUTION • SPIN CYCLE OVERDRIVE • MODEL X-9', 256, 234);

  // Side cooling louver vents
  for (const vx of [44, 392]) {
    for (let i = 0; i < 6; i++) {
      const vy = 292 + i * 20;
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(vx, vy, 76, 10, 4);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(vx + 4, vy + 10, 68, 2);
    }
  }

  // Hazard stripe band along bottom
  ctx.save();
  ctx.beginPath();
  ctx.rect(20, 444, 472, 44);
  ctx.clip();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(20, 444, 472, 44);
  ctx.fillStyle = '#0f172a';
  for (let x = -40; x < 560; x += 52) {
    ctx.beginPath();
    ctx.moveTo(x, 488);
    ctx.lineTo(x + 26, 488);
    ctx.lineTo(x + 48, 444);
    ctx.lineTo(x + 22, 444);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Machined corner bolts
  const bolts: Array<[number, number]> = [
    [40, 40],
    [472, 40],
    [40, 206],
    [472, 206],
    [40, 276],
    [472, 276],
    [40, 424],
    [472, 424],
  ];
  for (const [bx, by] of bolts) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(bx - 2, by - 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx - 5, by - 1, 10, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBossDisplayTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#090e17';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  // Digital spin readout
  ctx.fillStyle = '#5ed9d7';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPIN: MAX', 102, 32);

  // Red indicator bars
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < 3 ? '#f43f5e' : '#f59e0b';
    ctx.fillRect(190 + i * 13, 18, 9, 28);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);
  // Luminous winter twilight sky — deep sapphire zenith melting into glowing arctic indigo horizon
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#040a1e');
  g.addColorStop(0.28, '#081736');
  g.addColorStop(0.55, '#0f2854');
  g.addColorStop(0.8, '#1a3a6b');
  g.addColorStop(1, '#264a7d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft Milky Way galactic dust ribbon sweeping diagonally
  ctx.save();
  ctx.translate(512, 165);
  ctx.rotate(-0.18);
  const mw = ctx.createLinearGradient(0, -55, 0, 55);
  mw.addColorStop(0, 'rgba(130, 175, 255, 0)');
  mw.addColorStop(0.5, 'rgba(145, 195, 255, 0.14)');
  mw.addColorStop(1, 'rgba(130, 175, 255, 0)');
  ctx.fillStyle = mw;
  ctx.fillRect(-580, -55, 1160, 110);
  ctx.restore();

  // Warm city-horizon bounce along the lower band
  const horizonGlow = ctx.createLinearGradient(0, 340, 0, 512);
  horizonGlow.addColorStop(0, 'rgba(255, 190, 110, 0)');
  horizonGlow.addColorStop(0.65, 'rgba(92, 148, 224, 0.2)');
  horizonGlow.addColorStop(1, 'rgba(255, 195, 125, 0.18)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 340, 1024, 172);

  // Soft painted northern lights veil blending into animated GLSL ribbons
  const aurora = ctx.createLinearGradient(80, 75, 920, 220);
  aurora.addColorStop(0, 'rgba(45, 212, 191, 0)');
  aurora.addColorStop(0.28, 'rgba(45, 212, 191, 0.18)');
  aurora.addColorStop(0.58, 'rgba(56, 189, 248, 0.16)');
  aurora.addColorStop(0.8, 'rgba(129, 140, 248, 0.12)');
  aurora.addColorStop(1, 'rgba(45, 212, 191, 0)');
  ctx.fillStyle = aurora;
  ctx.beginPath();
  ctx.moveTo(0, 180);
  ctx.bezierCurveTo(260, 65, 640, 275, 1024, 115);
  ctx.lineTo(1024, 225);
  ctx.bezierCurveTo(640, 360, 260, 170, 0, 255);
  ctx.closePath();
  ctx.fill();

  // Varied twinkling stars (cool blue, crisp white, warm gold tints)
  const starCols = ['255,255,255', '210,234,255', '255,244,214', '186,230,253'];
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 340;
    const r = Math.random();
    const s = r > 0.94 ? 2.6 : r > 0.78 ? 1.8 : 1.1;
    const a = 0.45 + Math.random() * 0.55;
    const col = starCols[Math.floor(Math.random() * starCols.length)];
    ctx.fillStyle = `rgba(${col}, ${a})`;
    ctx.fillRect(x, y, s, s);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHammerRuneTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 128);

  // Dark metallic border frame
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 118);

  // Glowing carved cyan storm runes
  ctx.strokeStyle = '#5ed9d7';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#5ed9d7';
  ctx.shadowBlur = 10;

  // Center lightning zig-zag emblem
  ctx.beginPath();
  ctx.moveTo(136, 20);
  ctx.lineTo(114, 64);
  ctx.lineTo(134, 64);
  ctx.lineTo(118, 108);
  ctx.stroke();

  // Flanking geometric lines
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 34, 48, 60);
  ctx.strokeRect(184, 34, 48, 60);
  ctx.beginPath();
  ctx.moveTo(24, 64);
  ctx.lineTo(72, 64);
  ctx.moveTo(184, 64);
  ctx.lineTo(232, 64);
  ctx.stroke();

  return new THREE.CanvasTexture(c);
}

export function createSnowflakeTexture(color = '#ffffff'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  ctx.translate(32, 32);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -24);
    ctx.moveTo(0, -13);
    ctx.lineTo(-6, -18);
    ctx.moveTo(0, -13);
    ctx.lineTo(6, -18);
    ctx.moveTo(0, -19);
    ctx.lineTo(-4, -22);
    ctx.moveTo(0, -19);
    ctx.lineTo(4, -22);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

export function createAlertIconTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);

  // Bright warning badge circle
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#fef08a';
  ctx.stroke();

  // Bold exclamation mark
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(27, 13, 10, 23, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(32, 46, 5, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

export function createBrickBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#303030'; // recessed mortar
  ctx.fillRect(0, 0, 256, 256);

  const rows = 12;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let col = -1; col <= cols; col++) {
      const h = 185 + Math.floor((Math.random() - 0.5) * 45);
      ctx.fillStyle = `rgb(${h},${h},${h})`;
      ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export function createCobbleBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#181818';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const cols = 5;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let col = -1; col <= cols; col++) {
      const lum = 185 + Math.floor(Math.random() * 60);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.beginPath();
      ctx.roundRect(col * cw + offset + 5, r * rh + 5, cw - 10, rh - 10, 9);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

export function createRoofSlateTexture(baseHex = '#2a3545'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  const rows = 10;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset;
      const y = r * rh;
      const jitter = Math.floor((Math.random() - 0.5) * 28);
      ctx.fillStyle = `rgb(${Math.max(8, Math.min(240, br + jitter))},${Math.max(
        8,
        Math.min(240, bg + jitter)
      )},${Math.max(8, Math.min(245, bb + jitter))})`;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, cw - 2, rh - 2, 4);
      ctx.fill();

      // Subtle overlapping shadow under shingle
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(x, y + rh - 4, cw, 4);

      // Soft snow frost gathered on top ridge of random shingles
      if (Math.random() > 0.45) {
        ctx.fillStyle = 'rgba(232,243,255,0.42)';
        ctx.fillRect(x + 3, y + 1, cw - 6, 4 + Math.random() * 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.0);
  return tex;
}

export function createWarmWindowTexture(
  variant: 'shop' | 'apartment' | 'stained'
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);

  if (variant === 'stained') {
    ctx.fillStyle = '#1b1429';
    ctx.fillRect(0, 0, 256, 256);

    const cx = 128;
    const cy = 128;
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 120);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.35, '#fb923c');
    g.addColorStop(0.68, '#be123c');
    g.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.fill();

    // Gothic radial spokes
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
      ctx.stroke();
    }
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Rich interior amber-to-mahogany room glow gradient
  const bg = ctx.createRadialGradient(128, 112, 18, 128, 138, 165);
  bg.addColorStop(0, variant === 'shop' ? '#fff4cc' : '#ffebb3');
  bg.addColorStop(0.45, variant === 'shop' ? '#f5b041' : '#e59a38');
  bg.addColorStop(0.85, variant === 'shop' ? '#8e451d' : '#6e3214');
  bg.addColorStop(1, '#2b130a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  if (variant === 'shop') {
    // Cozy shop shelving & counter silhouette
    ctx.fillStyle = 'rgba(42, 18, 10, 0.55)';
    ctx.fillRect(10, 178, 236, 78); // wooden counter
    ctx.fillRect(16, 70, 88, 10);
    ctx.fillRect(16, 120, 88, 10);
    ctx.fillRect(152, 70, 88, 10);
    ctx.fillRect(152, 120, 88, 10);

    // Little wrapped gift boxes & bottles on shelves
    const itemCols = ['#b91c1c', '#0f766e', '#fef08a', '#7c2d12'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = itemCols[i % itemCols.length];
      ctx.fillRect(24 + (i % 3) * 26, i < 3 ? 52 : 102, 16, 18);
      ctx.fillRect(160 + (i % 3) * 26, i < 3 ? 50 : 100, 16, 20);
    }

    // Miniature decorated Christmas tree silhouette in center
    ctx.fillStyle = 'rgba(13, 62, 42, 0.8)';
    ctx.beginPath();
    ctx.moveTo(128, 72);
    ctx.lineTo(96, 178);
    ctx.lineTo(160, 178);
    ctx.closePath();
    ctx.fill();
    // Twinkling ornaments on window tree
    const orbs: Array<[number, number, string]> = [
      [128, 86, '#fef08a'],
      [118, 118, '#f43f5e'],
      [138, 126, '#5ed9d7'],
      [112, 152, '#fbbf24'],
      [142, 155, '#f43f5e'],
    ];
    for (const [ox, oy, oc] of orbs) {
      ctx.fillStyle = oc;
      ctx.beginPath();
      ctx.arc(ox, oy, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hanging warm pendant bulbs near top
    ctx.strokeStyle = 'rgba(30,20,10,0.7)';
    ctx.lineWidth = 3;
    [68, 128, 188].forEach((px) => {
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, 42);
      ctx.stroke();
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(px, 46, 8, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // Apartment window with drawn curtains & glowing table lamp
    ctx.fillStyle = 'rgba(54, 22, 18, 0.62)';
    // Left curtain
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(68, 0);
    ctx.quadraticCurveTo(42, 120, 22, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();
    // Right curtain
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(188, 0);
    ctx.quadraticCurveTo(214, 120, 234, 256);
    ctx.lineTo(256, 256);
    ctx.closePath();
    ctx.fill();

    // Small silhouette wreath in upper center
    ctx.strokeStyle = 'rgba(20, 62, 42, 0.72)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(128, 92, 24, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing candle glow along bottom sill
    ctx.fillStyle = 'rgba(255, 244, 195, 0.9)';
    ctx.fillRect(102, 210, 8, 22);
    ctx.fillRect(124, 200, 8, 32);
    ctx.fillRect(146, 210, 8, 22);
  }

  // Subtle frosted glass corner vignette + diagonal glass sheen reflection
  const frost = ctx.createRadialGradient(128, 128, 86, 128, 128, 185);
  frost.addColorStop(0, 'rgba(215, 238, 255, 0)');
  frost.addColorStop(1, 'rgba(215, 238, 255, 0.32)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(85, 0);
  ctx.lineTo(0, 140);
  ctx.lineTo(0, 65);
  ctx.closePath();
  ctx.fill();

  // Crisp dark timber frame & cross mullions
  ctx.strokeStyle = '#23160f';
  ctx.lineWidth = 14;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, variant === 'shop' ? 105 : 128);
  ctx.lineTo(256, variant === 'shop' ? 105 : 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createClockFaceTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 120);
  g.addColorStop(0, '#fffbeb');
  g.addColorStop(0.75, '#fde68a');
  g.addColorStop(1, '#d97706');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 112, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  // Hour tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 78, cy + Math.sin(a) * 78);
    ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
    ctx.stroke();
  }

  // Dramatic 11:55 PM Christmas Eve clock hands
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'round';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(-Math.PI / 2 - 0.15) * 56, cy + Math.sin(-Math.PI / 2 - 0.15) * 56);
  ctx.stroke();

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(-Math.PI / 2 - 0.52) * 80, cy + Math.sin(-Math.PI / 2 - 0.52) * 80);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignboardTexture(label: string, bgHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 84);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 34px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createIcePondTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 130);
  g.addColorStop(0, '#bae6fd');
  g.addColorStop(0.55, '#38bdf8');
  g.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle skate blade etchings & crystalline ice cracks
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    const sx = Math.random() * 256;
    const sy = Math.random() * 256;
    ctx.arc(sx, sy, 18 + Math.random() * 44, Math.random() * Math.PI, Math.random() * Math.PI + 1.2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


