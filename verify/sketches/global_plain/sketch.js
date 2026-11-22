// 検証用: global mode・静止画。p5.plotSvg を一度も呼ばない普通のスケッチ。
function setup() {
  const q = new URLSearchParams(location.search);
  createCanvas(parseInt(q.get('width')) || 800, parseInt(q.get('height')) || 800);
  noLoop();
}
function draw() {
  background(255);
  stroke(0);
  noFill();
  for (let i = 0; i < 20; i++) rect(40 + i * 20, 40 + i * 20, width - 80 - i * 40, height - 80 - i * 40);
  beginShape();
  for (let x = 0; x <= width; x += 10) curveVertex(x, height / 2 + random(-50, 50));
  endShape();
}
