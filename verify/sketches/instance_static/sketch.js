// 検証用: instance mode・静止画。plotSvg の README と同じく beginRecordSVG(p, …) を draw() の中で呼ぶ。
// arc() を含む（p5.plotSvg 0.1.x は arc の記録で p5.instance を読む）。
new p5((p) => {
  p.setup = () => {
    const q = new URLSearchParams(location.search);
    p.createCanvas(parseInt(q.get('width')) || 800, parseInt(q.get('height')) || 800);
    p.noLoop();
  };
  p.draw = () => {
    p.background(250);
    beginRecordSVG(p, 'instance.svg');
    p.stroke(0);
    p.noFill();
    const cx = p.width / 2, cy = p.height / 2, r = Math.min(p.width, p.height) * 0.4;
    p.arc(cx, cy, r * 2, r * 2, 0, p.PI * 1.5);
    p.bezier(cx - r, cy, cx - r / 2, cy - r, cx + r / 2, cy + r, cx + r, cy);
    for (let i = 0; i < 30; i++) p.line(p.random(p.width), p.random(p.height), p.random(p.width), p.random(p.height));
    p.circle(cx, cy, r / 2);
  };
});
