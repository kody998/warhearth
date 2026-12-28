// Soft-edged lights, drawn as the shadow of something out of sight: Safari has no blur for canvases, and hard edges show up as flat patches on anything shiny.
export function soften(g, px, color, draw) { g.save(); g.shadowBlur = px * 2; g.shadowColor = color; g.shadowOffsetX = 4000; g.fillStyle = '#000'; g.translate(-4000, 0); draw(g); g.restore(); }
// Gives a canvas's memory back at once. Phones allow a page only so much of it, and wait a long time before they clear up by themselves.
export const wipe = c => { if (c && 'getContext' in c) c.width = c.height = 0; };
