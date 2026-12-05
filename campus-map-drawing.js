function drawCampusMap(canvas) {
  const context = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const x = value => value * width / 100;
  const y = value => value * height / 100;
  const path = (points, color, lineWidth = 0) => {
    context.beginPath();
    for (const [index, [px, py]] of points.entries()) context[index === 0 ? 'moveTo' : 'lineTo'](x(px), y(py));
    if (lineWidth) {
      context.lineWidth = lineWidth;
      context.strokeStyle = color;
      context.stroke();
    } else {
      context.closePath();
      context.fillStyle = color;
      context.fill();
    }
  };
  const block = (px, py, w, h, angle = 0, color = '#d9e0de') => {
    context.save();
    context.translate(x(px), y(py));
    context.rotate(angle);
    context.fillStyle = color;
    context.fillRect(-x(w) / 2, -y(h) / 2, x(w), y(h));
    context.strokeStyle = '#bccac6';
    context.lineWidth = 1.5;
    context.strokeRect(-x(w) / 2, -y(h) / 2, x(w), y(h));
    context.restore();
  };
  context.fillStyle = '#edf2ee';
  context.fillRect(0, 0, width, height);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  path([[6,91],[5,67],[6,48],[9,30],[15,8],[19,3],[25,7],[34,20],[36,28],[44,30],[52,34],[55,22],[56,12],[61,8],[67,19],[67,35],[76,34],[86,26],[90,39],[92,48],[91,57],[83,61],[69,60],[62,68],[58,76],[46,85],[32,93],[19,98]], '#e6efe5');
  path([[10,45],[14,34],[20,31],[27,31],[22,41],[17,45],[11,58]], '#cde7d5');
  path([[51,23],[55,17],[62,17],[64,26],[64,37],[59,41],[54,37]], '#cbe3d1');
  path([[69,40],[77,37],[85,35],[88,40],[84,43],[72,43]], '#d4e8d6');
  path([[70,57],[81,57],[87,55],[90,53],[87,59],[77,62],[67,60]], '#cde7d5');
  path([[9,48],[9,36],[12,27],[15,14],[19,5],[24,7],[30,13],[33,22]], '#b7dce8', 9);
  path([[45,94],[58,85],[66,76],[75,75],[83,67],[89,66],[95,57],[98,56]], '#cce6ee', 7);
  block(19,16,6,10,.29,'#badbb9');
  for (const building of [[26,22,2.2,3.4,-.35],[29,23,2,3,-.35],[31,29,3.1,4],[30,36,3.6,5],[25,38,3,4],[21,46,3.4,4],[18,51,2.9,4],[23,57,3.3,4],[20,62,2.8,3],[25,65,2.6,3],[27,61,3,3],[28,70,3.5,4],[30,77,4.3,4.8,-.4],[32,85,4.8,4,-.4],[24,84,3.9,5],[20,79,3.4,4],[42,40,3,4,-.4],[47,45,3.3,4],[50,49,3.2,4],[54,45,2.8,4],[57,34,3.5,5,-.12],[61,36,3,3],[64,34,2.8,4,-.5],[62,48,5.2,4,.15],[43,60,5.2,5.4],[44,66,4.6,4],[45,73,5.4,5],[48,79,4.8,4,-.3],[36,63,3.4,4,.6],[36,70,3.4,4,.25],[39,74,2.5,3],[87,48,2.8,4,-.2]]) block(...building);
  const main = [[89,49],[86,44],[82,43],[78,43],[69,43],[62,43],[56,43],[51,41],[47,39],[42,35],[38,31],[34,23],[30,27],[24,33],[19,39],[15,46],[13,54],[13,65],[13,76],[14,85],[18,90],[24,91],[32,88],[39,85],[47,81],[54,76],[60,70],[64,61],[68,55],[78,54],[85,54],[89,49]];
  const minor = [
    [[13,65],[17,62],[21,56],[25,55],[30,56],[33,61],[34,71],[38,80],[42,83]],
    [[14,73],[18,68],[24,64],[29,63],[33,62]],
    [[14,80],[20,76],[26,75],[30,74],[35,70]],
    [[37,31],[41,40],[42,46],[42,53],[39,56]],
    [[53,42],[51,48],[47,53]],[[60,43],[57,50],[55,54]],[[57,43],[58,37],[62,36]],
    [[89,49],[96,49],[100,50]]
  ];
  for (const route of minor) {
    path(route, '#c5d0cb', 14);
    path(route, '#fff', 9);
  }
  path(main, '#d2be91', 24);
  path(main, '#fff5db', 18);
  context.fillStyle = '#4d6861';
  context.font = '600 18px Segoe UI, sans-serif';
  context.fillText('Campus Road', x(66), y(39.5));
  context.fillText('Hostel area', x(33), y(19));
  context.font = '600 19px Segoe UI, sans-serif';
  context.fillStyle = '#698277';
  context.fillText('IIM LUCKNOW', x(69), y(72));
}
