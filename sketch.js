delete window.VERSION;
let video;                 // 摄像头视频
let faceMesh;
let faceResults = [];      // 人脸关键点结果
let fireParticles = [];    // 火焰粒子数组
let letters = [];          // 所有字母对象
let pixelSize = 10;        // 像素块大小
let textSample = "SHALL I COMPARE THEE TO A SUMMER'S DAY? "; // 字母来源文本
let grid = [];             // 二维网格，用于碰撞检测
let cols, rows;            // 网格列数
let rainLetters = [];      // 下落中的红色字母
let rainText = "SHALL I COMPARE THEE TO A SUMMER'S DAY? ";
let rainIndex = 0;         // 当前使用到的字符索引
let rainInterval = 120;    // 生成雨字母的时间间隔
let rainLastTime = 0;      // 上一次生成时间
let rainCols;              // 雨的列数
let rainHeights = [];      // 每一列已经堆积的高度
function setup() {
  createCanvas(640, 480);

  // 摄像头初始化
  video = createCapture(VIDEO);
  video.size(width, height);
  video.hide();
  faceMesh = new FaceMesh({
    locateFile: file =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
  });

  faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7
  });

  // 接收人脸关键点数据
  faceMesh.onResults(r => {
    faceResults = r.multiFaceLandmarks;
  });
  const cam = new Camera(video.elt, {
    onFrame: async () => {
      await faceMesh.send({ image: video.elt });
    },
    width: 640,
    height: 480
  });
  cam.start();
  // 文字绘制基础设置
  colorMode(RGB, 255);
  textFont('monospace');
  textAlign(CENTER, CENTER);
  // 构建像素网格
  cols = ceil(width / pixelSize);
  rows = ceil(height / pixelSize);

  for (let y = 0; y < rows; y++) {
    grid[y] = [];
    for (let x = 0; x < cols; x++) {
      grid[y][x] = [];
    }
  }
  // 初始化每一个像素字母
  let charIndex = 0;
  for (let y = 0; y < height; y += pixelSize) {
    for (let x = 0; x < width; x += pixelSize) {
      let ch = textSample[charIndex % textSample.length];
      let letter = new Letter(x, y, ch);
      letters.push(letter);

      let gx = floor(x / pixelSize);
      let gy = floor(y / pixelSize);
      grid[gy][gx].push(letter);

      charIndex++;
    }
  }
  // 初始化字母雨列高度
  rainCols = floor(width / pixelSize);
  for (let i = 0; i < rainCols; i++) {
    rainHeights[i] = 0;
  }
}
// 每一帧绘制
function draw() {
  video.loadPixels();        // 读取摄像头像素
  drawPixelatedVideo();     // 像素化视频 + 字母
  emitFire();               // 嘴巴喷火
  updateFire();             // 更新火焰
  drawRainLetters();        // 红色字母雨
}
class Letter {
  constructor(x, y, char) {
    this.x = x;
    this.spawnY = y;
    this.posY = y;
    this.char = char;
    this.velY = 0;
    this.falling = false;
    this.landed = false;
    this.timer = 0;
    this.baseGray = 200;
    this.currentColor = map(this.baseGray, 0, 150, 255, 50);
  }

  // 被火焰击中
  hit() {
    if (!this.falling && !this.landed) {
      this.falling = true;
      this.velY = 2;
      this.currentColor = color(255, 0, 0);
    }
  }

  // 更新物理状态
  update() {
    if (this.falling) {
      this.velY += 0.5;
      this.posY += this.velY;

      let ground = height - pixelSize / 2;
      if (this.posY >= ground) {
        this.posY = ground;
        this.velY = 0;
        this.falling = false;
        this.landed = true;
        this.timer = millis();
      }
    }

    // 4 秒后重置
    if (this.landed && millis() - this.timer > 4000) {
      this.reset();
    }
  }

  // 回到初始状态
  reset() {
    this.posY = this.spawnY;
    this.velY = 0;
    this.falling = false;
    this.landed = false;
    this.currentColor = map(this.baseGray, 0, 150, 255, 50);
  }

  // 绘制字母
  show(gray) {
    if (!this.falling && !this.landed) {
      this.currentColor = map(gray, 0, 150, 255, 50);
    }
    fill(this.currentColor);
    noStroke();
    text(this.char, this.x + pixelSize / 2, this.posY + pixelSize / 2);
  }
}
// 像素化摄像头画面
function drawPixelatedVideo() {
  let idx = 0;
  textSize(pixelSize * 0.8);
  strokeWeight(1.5);

  for (let y = 0; y < height; y += pixelSize) {
    for (let x = 0; x < width; x += pixelSize) {
      let i = (y * width + x) * 4;
      let r = video.pixels[i];
      let g = video.pixels[i + 1];
      let b = video.pixels[i + 2];

      let gray = 0.299 * r + 0.587 * g + 0.114 * b;
      let blockGray = constrain(map(gray, 0, 255, 0, 150), 0, 150);

      fill(blockGray);
      stroke(255);
      rect(x, y, pixelSize, pixelSize);

      letters[idx].update();
      letters[idx].show(blockGray);
      idx++;
    }
  }
}
// 嘴巴喷火
function emitFire() {
  if (!faceResults || faceResults.length === 0) return;

  let face = faceResults[0];
  let u = face[13]; // 上唇
  let l = face[14]; // 下唇

  let x = (u.x + l.x) * 0.5 * width;
  let y = (u.y + l.y) * 0.5 * height;

  let mouthOpen = dist(
    u.x * width, u.y * height,
    l.x * width, l.y * height
  );

  if (mouthOpen > 15) {
    let count = int(map(mouthOpen, 15, 60, 6, 20));
    for (let i = 0; i < count; i++) {
      fireParticles.push(new ArtFireParticle(x, y, mouthOpen));
    }
  }
}
function updateFire() {
  for (let i = fireParticles.length - 1; i >= 0; i--) {
    let p = fireParticles[i];

    if (p.shape === 1) {
      let gx = floor(p.pos.x / pixelSize);
      let gy = floor(p.pos.y / pixelSize);

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          let nx = gx + dx;
          let ny = gy + dy;
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
            grid[ny][nx].forEach(letter => {
              let lx = letter.x + pixelSize / 2;
              let ly = letter.posY + pixelSize / 2;
              if (dist(p.pos.x, p.pos.y, lx, ly) < p.size / 2 + pixelSize / 2) {
                letter.hit();
              }
            });
          }
        }
      }
    }

    p.update();
    p.display();
    if (p.isDead()) fireParticles.splice(i, 1);
  }
}
// 火焰粒子
class ArtFireParticle {
  constructor(x, y, power) {
    this.pos = createVector(x, y);
    let spread = map(power, 15, 60, 5, 40);
    this.vel = createVector(random(-spread, spread) * 0.02, -random(2, 5));
    this.life = 100;
    this.size = random(12, 32);
    this.shape = int(random(3));
    this.hue = random(10, 60);
    if (random() < 0.25) this.hue = random(280, 330);
  }

  update() {
    this.pos.add(this.vel);
    this.vel.y -= 0.08;
    this.vel.x *= 1.02;
    this.life -= 2;
    this.size *= 0.96;
  }

  display() {
    colorMode(HSB, 360, 100, 100, 100);
    noStroke();
    fill(this.hue, 90, 100, this.life);
    push();
    translate(this.pos.x, this.pos.y);

    if (this.shape === 0) ellipse(0, 0, this.size);
    else if (this.shape === 1)
      triangle(-this.size / 2, this.size / 2,
               this.size / 2, this.size / 2,
               0, -this.size);
    else drawStar(0, 0, this.size * 0.3, this.size * 0.7, 5);

    pop();
  }

  isDead() {
    return this.life <= 0 || this.size < 2;
  }
}
// 画星形
function drawStar(x, y, r1, r2, n) {
  let angle = TWO_PI / n;
  let half = angle / 2;
  beginShape();
  for (let a = 0; a < TWO_PI; a += angle) {
    vertex(cos(a) * r2, sin(a) * r2);
    vertex(cos(a + half) * r1, sin(a + half) * r1);
  }
  endShape(CLOSE);
}
class RainLetter {
  constructor(char) {
    this.char = char;
    this.col = floor(random(rainCols));
    this.x = this.col * pixelSize + pixelSize / 2;
    this.y = -20;
    this.speed = random(2, 4);
    this.landed = false;
    this.targetY = height;
  }

  update() {
    if (!this.landed) {
      this.y += this.speed;
      if (this.y >= this.targetY) {
        this.y = this.targetY;
        this.landed = true;
        rainHeights[this.col] += pixelSize;
      }
    }
  }

  display() {
    push();
    colorMode(RGB, 255);
    fill(255, 0, 0);
    noStroke();
    textSize(pixelSize);
    text(this.char, this.x, this.y);
    pop();
  }
}
function drawRainLetters() {
  if (millis() - rainLastTime > rainInterval) {
    let letter = new RainLetter(
      rainText[rainIndex % rainText.length]
    );
    letter.targetY = height - rainHeights[letter.col] - pixelSize / 2;
    rainLetters.push(letter);
    rainIndex++;
    rainLastTime = millis();
  }

  for (let i = rainLetters.length - 1; i >= 0; i--) {
    rainLetters[i].update();
    rainLetters[i].display();
  }
}
