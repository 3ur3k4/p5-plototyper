// 検証用: global mode・アニメーション。前身の雛形と同じく draw() の中で毎回 beginRecordSVG する。
let bDoExportSvg = true;
function setup() {
  const q = new URLSearchParams(location.search);
  createCanvas(parseInt(q.get('width')) || 800, parseInt(q.get('height')) || 800);
}
function draw() {
  background(240);
  if (bDoExportSvg) beginRecordSVG(this, 'anim.svg');
  stroke(0);
  noFill();
  translate(width / 2, height / 2);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (TWO_PI * i) / n + frameCount * 0.01;
    line(0, 0, cos(a) * width * 0.4, sin(a) * width * 0.4);
  }
  circle(0, 0, width * 0.2 + sin(frameCount * 0.05) * width * 0.05);
}
