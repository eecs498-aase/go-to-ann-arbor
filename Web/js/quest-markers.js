export const QUEST_MARKERS = {
  available: { icon: '!', label: 'Quest available', fill: '#ffcb05', ink: '#10243b' },
  objective: { icon: '◆', label: 'Quest objective', fill: '#245789', ink: '#fff' },
  'turn-in': { icon: '✓', label: 'Ready to turn in', fill: '#196648', ink: '#fff' },
  tracked: { icon: '', label: 'Tracked destination', fill: '#10243b', ink: '#fff' },
};

export function drawQuestMarker(ctx, x, y, marker, radius) {
  const style = QUEST_MARKERS[marker.kind];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = style.fill;
  ctx.fill();
  ctx.strokeStyle = '#10243b';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (marker.tracked) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }
  ctx.font = `bold ${radius * 1.4}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = style.ink;
  ctx.fillText(style.icon, 0, 0);
  ctx.restore();
}
