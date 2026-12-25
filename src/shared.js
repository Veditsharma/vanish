var ATTACH_EVENT = 'vanish:attach';
var BEAT_ATTR = 'data-vanish-beat';
var ENDED_ATTR = 'data-vanish-ended';
var DEFAULT_CONFIG = {
  effect: 'none',
  eraseLive: false,
  grow: 12,
  collapsed: false,
};
function drawCover(canvas) {
  let c2 = canvas.getContext('2d');
  if (c2) {
    c2.fillStyle = '#111';
    c2.fillRect(0, 0, canvas.width, canvas.height);
    c2.fillStyle = '#888';
    c2.font = `${Math.round(canvas.height / 14)}px sans-serif`;
    c2.textAlign = 'center';
    c2.textBaseline = 'middle';
    c2.fillText('camera paused', canvas.width / 2, canvas.height / 2);
  }
}

export { ATTACH_EVENT, BEAT_ATTR, ENDED_ATTR, DEFAULT_CONFIG, drawCover };
