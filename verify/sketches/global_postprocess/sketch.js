// 検証用: SVG の後処理（枠で切る・点を直す・用紙に置く）で扱う図形をひととおり描く。
// 枠の外へ出る曲線、点、translate / rotate の中の図形、円弧、枠をまたぐ円と矩形。
function setup() {
  const q = new URLSearchParams(location.search);
  createCanvas(parseInt(q.get('width')) || 800, parseInt(q.get('height')) || 600);
  noLoop();
}
function draw() {
  background(255);
  stroke(0);
  noFill();
  // 枠の外へ大きくはみ出す曲線
  for (let k = 0; k < 12; k++) {
    beginShape();
    for (let x = -100; x <= width + 100; x += 40) curveVertex(x, height * (k + 1) / 13 + (noise(x * 0.01, k) - 0.5) * height * 0.6);
    endShape();
  }
  // 点の格子（右端の列は枠の外）
  for (let x = 20; x <= width + 40; x += 20) point(x, 20);
  // translate / rotate の中の矩形と円弧
  push();
  translate(width / 2, height / 2);
  for (let k = 0; k < 6; k++) {
    rotate(PI / 12);
    rect(-width * 0.2, -height * 0.15, width * 0.4, height * 0.3);
  }
  arc(0, 0, width * 0.5, width * 0.5, 0, PI + QUARTER_PI);
  pop();
  // 枠をまたぐ円と矩形
  circle(0, height, width * 0.3);
  rect(width - 60, -30, 120, 90);
}
