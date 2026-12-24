// Shared by the test pages. A live canvas stream stands in for a media file: it gives a
// real playing <video> with real dimensions (640x360) and no binary to commit.
(() => {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  let frame = 0;
  setInterval(() => {
    frame++;
    ctx.fillStyle = '#103050';
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = '#6ee7c8';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('TOP', 24, 80);
    ctx.fillRect((frame * 4) % 600, 300, 40, 40);
  }, 33);
  const stream = canvas.captureStream(30);
  for (const video of document.querySelectorAll('video')) {
    video.srcObject = stream;
    video.play();
  }
})();
