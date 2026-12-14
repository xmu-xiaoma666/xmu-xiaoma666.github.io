const isLight = () => getComputedStyle(document.documentElement).getPropertyValue('--icon').trim() === '0';

// Render the three model signatures at display resolution, only on size or theme changes.
function drawSignature(canvas) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2.5);
  canvas.width = Math.round(width*ratio);
  canvas.height = Math.round(height*ratio);
  const ctx = canvas.getContext('2d');
  const scale = Math.min(width / 320, height / 162) * ratio;
  ctx.setTransform(scale, 0, 0, scale, canvas.width/2, canvas.height/2);
  const form = canvas.dataset.form;
  const palette = isLight() ? {
    reasoning: ['#21315f','#287af0','#20aeb7'], vision: ['#813051','#f06132','#e99540'], document: ['#134e61','#18aaa0','#187ab5']
  } : {
    reasoning: ['#4b71ff','#b4f3ff','#65bfff'], vision: ['#bc6eec','#ffb788','#ff795b'], document: ['#2882e3','#a7ffed','#36d4cf']
  };
  const tint = ctx.createLinearGradient(-116,-28,116,28);
  palette[form].forEach((color,index) => tint.addColorStop(index/2,color));
  ctx.strokeStyle = tint;
  ctx.lineWidth = 1.15;
  for(let line = 0; line < 44; line++) {
    const phase = line / 43;
    ctx.globalAlpha = .35 + .58*Math.sin(phase*Math.PI);
    ctx.beginPath();
    if (form === 'vision') {
      ctx.ellipse(0,0,99-42*phase,29+10*phase,1.6*phase-.8,0,Math.PI*2);
    } else if (form === 'reasoning') {
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        const wave = Math.sin(Math.PI*t) ** .82;
        ctx.lineTo((t-.5)*296, (62*Math.sin(6.4*t + 2.88*phase) - 14*Math.sin(10*t))*wave + (phase-.5)*21);
      }
    } else {
      const y = 101*(phase-.5);
      const x = 37*(phase-.5);
      ctx.moveTo(x-114,y+5);
      ctx.bezierCurveTo(x-34,y+71-111*phase,x+18,y-94+95*phase,x+114,y-8);
    }
    ctx.stroke();
  }
}
const signatures = document.querySelectorAll('.model-art');
const sizes = new ResizeObserver(entries => entries.forEach(entry => drawSignature(entry.target)));
signatures.forEach(canvas => sizes.observe(canvas));
const repaint = () => signatures.forEach(drawSignature);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);
new MutationObserver(repaint).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
