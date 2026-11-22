// 検証用: instance mode・アニメーション。p5.plotSvg を一度も呼ばない（対象をブリッジが推定する）。
new p5((p) => {
  p.setup = () => {
    const q = new URLSearchParams(location.search);
    p.createCanvas(parseInt(q.get('width')) || 800, parseInt(q.get('height')) || 800);
  };
  p.draw = () => {
    p.background(255);
    p.stroke(0);
    p.noFill();
    const t = p.frameCount * 0.02;
    for (let k = 0; k < 8; k++) {
      p.beginShape();
      for (let x = 0; x <= p.width; x += 20) p.vertex(x, p.height * (k + 1) / 9 + Math.sin(x * 0.01 + t + k) * 40);
      p.endShape();
    }
  };
});
