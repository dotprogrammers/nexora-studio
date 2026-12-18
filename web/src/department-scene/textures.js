import * as THREE from 'three';

// Local textures adapted from the detailed office. The floor and standalone player need no asset requests.
function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function screenTexture(index) {
  return canvasTexture(640, 384, (c, w, h) => {
    c.fillStyle = '#142323'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#243635'; c.fillRect(0, 0, w, 30);
    ['#ff795f', '#e9ba6b', '#98ceb7'].forEach((color, i) => {
      c.fillStyle = color; c.beginPath(); c.arc(17 + i * 17, 15, 4, 0, Math.PI * 2); c.fill();
    });
    c.fillStyle = '#1a2c2a'; c.fillRect(0, 30, 108, h);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i === index ? '#54736b' : '#3a514c';
      c.fillRect(14 + (i % 3) * 5, 53 + i * 25, 66 - (i % 2) * 14, 5);
    }
    if (index % 3 === 1) {
      c.fillStyle = '#e4d9bd'; c.fillRect(132, 54, 480, 304);
      c.fillStyle = '#234b42'; c.fillRect(154, 77, 436, 72);
      c.fillStyle = '#e78552'; c.beginPath(); c.arc(515, 113, 23, 0, 7); c.fill();
      [0, 1, 2].forEach(i => {
        c.fillStyle = ['#c4c8ad', '#c4a67c', '#d0bd9e'][i]; c.fillRect(154 + i * 149, 171, 137, 120);
        c.fillStyle = '#34564a'; c.fillRect(163 + i * 149, 306, 111, 7);
        c.fillStyle = '#85927b'; c.fillRect(163 + i * 149, 323, 74, 5);
      });
    } else if (index % 3 === 2) {
      c.fillStyle = '#a8e2cf'; c.font = 'bold 29px monospace'; c.fillText('72.8%', 140, 86);
      c.fillStyle = '#66867b'; c.fillRect(140, 102, 125, 5);
      for (let i = 0; i < 12; i++) {
        const bh = 35 + ((i * 29 + index * 13) % 135);
        c.fillStyle = i > 8 ? '#ff9255' : '#699b88'; c.fillRect(140 + i * 38, 295 - bh, 24, bh);
      }
      c.strokeStyle = '#3a514c'; c.lineWidth = 1;
      [140, 190, 240, 295].forEach(y => { c.beginPath(); c.moveTo(131, y); c.lineTo(612, y); c.stroke(); });
      c.fillStyle = '#77958a'; c.fillRect(141, 331, 340, 6);
    } else {
      const colors = ['#83c7ab', '#d4b780', '#86a8b4', '#bb9bb6', '#708b80'];
      for (let row = 0; row < 17; row++) {
        c.fillStyle = '#4e6b60'; c.fillRect(126, 53 + row * 17, 12, 3);
        let x = 155 + (row % 4) * 17;
        for (let j = 0; j < 3 + row % 3; j++) {
          c.fillStyle = colors[(row + j + index) % colors.length];
          const width = 24 + ((row * 31 + j * 13) % 67);
          c.fillRect(x, 53 + row * 17, width, 5); x += width + 10;
        }
      }
    }
    c.fillStyle = '#75b49a'; c.fillRect(0, h - 12, w, 12);
  });
}

export function skylineTexture() {
  return canvasTexture(2048,512,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,430);
    sky.addColorStop(0,'#64bff5');sky.addColorStop(.6,'#bfe5fa');sky.addColorStop(1,'#fff1d8');
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    for(let i=0;i<11;i++){
      const x=i*203,y=40+(i*73)%148;
      const cloud=c.createRadialGradient(x,y,2,x,y,145);
      cloud.addColorStop(0,'#ffffffaa');cloud.addColorStop(1,'#ffffff00');
      c.fillStyle=cloud;c.fillRect(x-150,y-150,300,300);
    }
    for(let row=0;row<3;row++)for(let i=0;i<32;i++){
      const x=i*71-row*24,y=118+row*83+(i*2213+row*53)%142, bw=32+(i*17)%45;
      c.fillStyle=['#accbdc','#86adc6','#617f97'][row];c.fillRect(x,y,bw,h-y);
      c.fillStyle='#ffffff63';c.fillRect(x,y,bw*.3,h-y);
      c.fillStyle='#5e859a88';c.fillRect(x+6,y-9,bw*.54,9);
      for(let j=y+5;j<h;j+=13) {
        c.fillStyle='#def3ff99';
        for(let q=x+6;q<x+bw-3;q+=10) c.fillRect(q,j,5,6);
      }
    }
  });
}

export function timberTexture() {
  return canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#e5d2b5';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 750; i++) {
      const y = (i * 67.31) % h;
      c.lineWidth = .4 + (i % 7) * .22;
      c.strokeStyle = i % 3 ? 'rgba(88,44,19,.09)' : 'rgba(255,247,214,.23)';
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(150, y + Math.sin(i) * 7, 310, y - Math.sin(i / 2) * 9, w, y + Math.sin(i / 3) * 2);
      c.stroke();
    }
    for (const [x, y, radius] of [[110, 303, 120], [390, 95, 100]]) {
      for (let i = 0; i < 12; i++) {
        c.strokeStyle = 'rgba(116,61,26,.10)';
        c.beginPath();
        c.ellipse(x, y, radius * (.15 + i / 12), 1 + i * .84, .025, 0, Math.PI * 2);
        c.stroke();
      }
    }
  });
}

export function weaveTexture() {
  return canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#ddd6ca';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 128; i += 2) {
      c.fillStyle = i % 6 ? '#e5dfd3' : '#d0cabd';
      c.fillRect(i, 0, 1, h);
      c.fillStyle = '#98877c2b';
      c.fillRect(0, i, w, 1);
    }
  });
}

export function shadowTexture() {
  return canvasTexture(128, 128, (c, w, h) => {
    const gradient = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, '#342016a0');
    gradient.addColorStop(.43, '#34201665');
    gradient.addColorStop(1, '#34201600');
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
  });
}

export function planningTexture() {
  return canvasTexture(512, 332, (c, w, h) => {
    c.fillStyle = '#f5ead4';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#344640';
    c.font = '600 26px system-ui, sans-serif';
    c.fillText('Studio planning', 30, 46);
    for (let i = 0; i < 15; i++) {
      const x = 28 + i % 5 * 94, y = 67 + Math.floor(i / 5) * 83;
      c.fillStyle = ['#edbc72', '#df9985', '#b9c7a2', '#f3ce8a', '#a0bfc3'][i % 5];
      c.fillRect(x, y, 80, 65);
      c.fillStyle = '#40524c96';
      for (let row = 0; row < 3; row++) c.fillRect(x + 9, y + 14 + row * 10, 57 - (row * 11 + i * 3) % 27, 3);
    }
  });
}

// Mown lawn: two stripe bands and fine blade noise. Repeats every few meters on the ground plane.
export function lawnTexture() {
  const texture = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#5a7843';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#62814a';
    c.fillRect(0, 0, w / 2, h);
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const blades = ['#4b6a3a', '#6d8d52', '#557540', '#78975a', '#46633a', '#82a063'];
    for (let i = 0; i < 26000; i++) {
      c.fillStyle = blades[i % blades.length];
      c.globalAlpha = .18 + random() * .32;
      c.fillRect(random() * w, random() * h, 1 + random() * 1.4, 2 + random() * 4);
    }
    c.globalAlpha = 1;
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

// Nexora sign for the front-wall plaque and the path monument: the N mark (violet and
// cyan pillars, violet-to-pink diagonal, cyan orbit, pink node) beside the wordmark.
function drawNexoraMark(c, x, y, size) {
  const s = size / 512;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.save();
  c.translate(256, 256);
  c.rotate(-24 * Math.PI / 180);
  c.beginPath();
  c.ellipse(0, 0, 208, 84, 0, 0, Math.PI * 2);
  c.strokeStyle = 'rgba(6, 182, 212, .45)';
  c.lineWidth = 6;
  c.stroke();
  c.restore();
  const diagonal = c.createLinearGradient(128, 128, 384, 384);
  diagonal.addColorStop(0, '#7C3AED');
  diagonal.addColorStop(1, '#EC4899');
  c.fillStyle = diagonal;
  c.beginPath();
  c.moveTo(128, 128);
  c.lineTo(192, 128);
  c.lineTo(384, 384);
  c.lineTo(320, 384);
  c.closePath();
  c.fill();
  c.fillStyle = '#7C3AED';
  c.fillRect(128, 128, 64, 256);
  c.fillStyle = '#06B6D4';
  c.fillRect(320, 128, 64, 256);
  c.beginPath();
  c.arc(384, 128, 28, 0, Math.PI * 2);
  c.fillStyle = '#EC4899';
  c.fill();
  c.lineWidth = 8;
  c.strokeStyle = '#050816';
  c.stroke();
  c.restore();
}

export function signTexture() {
  return canvasTexture(1024, 288, (c, w, h) => {
    const panel = c.createLinearGradient(0, 0, 0, h);
    panel.addColorStop(0, '#0f1533');
    panel.addColorStop(1, '#080b1d');
    c.fillStyle = panel;
    c.fillRect(0, 0, w, h);
    const strip = c.createLinearGradient(0, 0, w, 0);
    strip.addColorStop(0, '#7C3AED');
    strip.addColorStop(.55, '#06B6D4');
    strip.addColorStop(1, '#EC4899');
    c.fillStyle = strip;
    c.fillRect(0, h - 12, w, 12);
    // Centre mark + wordmark; the mark's visible extent is x 48..464 of its 512 box.
    const markSize = 214, scale = markSize / 512, markWidth = 416 * scale, gap = 40;
    c.font = '700 120px system-ui, sans-serif';
    const word = Math.min(c.measureText('NEXORA').width, 620);
    const left = Math.max(24, (w - markWidth - gap - word) / 2);
    drawNexoraMark(c, left - 48 * scale, 150 - 240 * scale, markSize);
    const textX = left + markWidth + gap;
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#f5f3ff';
    c.fillText('NEXORA', textX, 160, w - textX - 28);
    c.fillStyle = '#67e8f9';
    c.font = '600 48px system-ui, sans-serif';
    c.fillText('S T U D I O', textX + 4, 224, w - textX - 32);
  });
}
