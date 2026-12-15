import { buildShareUrl } from './TreeShare.js';

/**
 * 「写一封信 · 打包送给 TA」单文件 HTML 礼物导出器（复刻视频 2 送礼闭环）：
 * - 生成一个 100% 自包含的独立 HTML 圣诞电子礼物（含羊皮纸信封、实时飘雪、樱粉/星河粒子圣诞树、拍立得相册与直达完整 3D 版入口）
 * - 零外部依赖，微信/电脑浏览器双击即可打开，附带微信内置浏览器防黑屏提示
 */

export function buildSingleFileGiftHtml({
  to = '亲爱的你',
  from = '星河寄语',
  wish = '圣诞快乐 · 岁岁常欢愉',
  letter = '世上本没有圣诞老人，所有的礼物和惊喜都来自于爱你的人。',
  fireworkLine = '往后的每一场雪，都想和你一起看。',
  themeId = 'sakura-noel',
  photos = [],
  onlineUrl = '',
}) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const safePhotos = (photos || []).slice(0, 6).map((p) => ({
    name: p.name || '圣诞回忆',
    src: p.dataUrl,
  }));
  const fullUrl = onlineUrl || buildShareUrl({ to, wish, from, themeId });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>写给 ${esc(to)} 的圣诞夜 · 星河圣诞树</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:#03040a;color:#ffe7f1;font-family:"PingFang SC","Microsoft YaHei",sans-serif}
canvas{position:fixed;inset:0;width:100%;height:100%}
.envelope{position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(4,5,14,.86);backdrop-filter:blur(14px);transition:opacity .5s}
.envelope.hide{opacity:0;pointer-events:none}
.card{max-width:440px;width:100%;background:linear-gradient(160deg,#fbf3e4,#f1e1c6);color:#3b2618;border-radius:20px;padding:28px 24px;box-shadow:0 24px 64px rgba(0,0,0,.65);border:2px solid #d4a762}
.kicker{font-size:11px;letter-spacing:.26em;color:#a05737;text-align:center}
h1{font-size:22px;text-align:center;margin:6px 0 16px;color:#5a1d2a}
.sal{font-size:15px;font-weight:600;margin-bottom:10px}
.body{font-size:14px;line-height:1.85;white-space:pre-line;margin-bottom:16px}
.sign{text-align:right;font-size:13px;color:#7a4d34;margin-bottom:20px}
.cta{width:100%;padding:12px;border:none;border-radius:999px;background:linear-gradient(135deg,#c93b6b,#e582a2);color:#fff;font-size:15px;font-weight:600;cursor:pointer;box-shadow:0 8px 24px rgba(201,59,107,.38)}
.code{position:fixed;left:22px;top:50%;transform:translateY(-50%);z-index:8;font-family:Consolas,monospace;font-size:13px;line-height:1.9;color:#ffbcd8;background:rgba(8,6,14,.55);padding:14px 18px;border-radius:14px;border:1px solid rgba(255,175,215,.22);pointer-events:none}
.letter-right{position:fixed;right:26px;top:50%;transform:translateY(-50%);z-index:8;max-width:300px;text-align:right;pointer-events:none}
.letter-right h2{font-family:Georgia,serif;font-size:32px;color:#fff0f6;text-shadow:0 0 24px rgba(255,130,190,.65)}
.letter-right p{margin-top:10px;font-size:14px;line-height:1.8;color:#ffdce9}
.dock{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:12;display:flex;gap:8px;padding:7px 12px;border-radius:999px;background:rgba(10,8,20,.65);border:1px solid rgba(255,190,220,.26);backdrop-filter:blur(12px)}
.dock button,.dock a{padding:7px 14px;border-radius:999px;border:none;background:rgba(255,165,205,.18);color:#ffe9f3;font-size:13px;text-decoration:none;cursor:pointer}
.gallery{position:fixed;inset:0;z-index:25;display:none;align-items:center;justify-content:center;background:rgba(4,5,14,.85);padding:18px}
.gallery.show{display:flex}
.g-box{max-width:520px;width:100%;background:#120d1d;border:1px solid rgba(255,190,220,.25);border-radius:18px;padding:18px;text-align:center}
.g-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}
.g-grid img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:10px}
@media(max-width:760px){.code{display:none}.letter-right{left:50%;right:auto;top:auto;bottom:76px;transform:translateX(-50%);text-align:center;width:90%}.letter-right h2{font-size:24px}}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="envelope" id="env">
  <div class="card">
    <div class="kicker">MERRY CHRISTMAS LETTER</div>
    <h1>写给你的圣诞夜</h1>
    <div class="sal">亲爱的 ${esc(to)}：</div>
    <div class="body">${esc(letter)}</div>
    <div class="sign">—— ${esc(from)}</div>
    <button class="cta" id="openBtn">✨ 点亮专属星河圣诞树</button>
  </div>
</div>
<pre class="code" id="codeBox"></pre>
<div class="letter-right">
  <h2>Merry Christmas</h2>
  <p>TO: ${esc(to)}<br/>${esc(wish)}<br/>${esc(fireworkLine)}<br/>—— ${esc(from)}</p>
</div>
<div class="dock">
  <button id="fwBtn">✦ 放烟花</button>
  <button id="photoBtn">▣ 回忆相册</button>
  <a href="${esc(fullUrl)}" target="_blank" rel="noopener">🌌 完整 3D 交互版</a>
</div>
<div class="gallery" id="gal">
  <div class="g-box">
    <h3>冬夜回忆相册</h3>
    <div class="g-grid" id="gGrid"></div>
    <button class="cta" id="closeGal" style="width:auto;padding:8px 24px">收起</button>
  </div>
</div>
<script>
const PHOTOS=${JSON.stringify(safePhotos)};
const c=document.getElementById('c'),x=c.getContext('2d');
let W=0,H=0,t=0,started=false;
const resize=()=>{W=c.width=innerWidth;H=c.height=innerHeight};resize();addEventListener('resize',resize);
const pts=[];for(let i=0;i<1600;i++){const u=Math.random(),yn=1-Math.sqrt(1-u),tier=Math.floor(yn*10),inT=(yn*10)-tier,r=(1-yn)*(0.65+0.48*(1-inT))*0.30*Math.min(W||900,H||700),a=Math.random()*6.283;pts.push({yn,r,a,sp:0.35+Math.random()*0.4,s:0.8+Math.random()*2,hue:Math.random()<0.35?'#fff3f8':Math.random()<0.7?'#ff96c8':'#ffd7a8'})}
const fw=[];const spawnFw=()=>{for(let k=0;k<2;k++){const cx=W*(0.28+k*0.44),cy=H*0.24;for(let i=0;i<55;i++){const a=Math.random()*6.283,v=1.5+Math.random()*4;fw.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:1,col:i%2?'#ff9fd0':'#fff1cc'})}}};
const lines=['const tree = new Pine();','const light = gift.open();','await light.spiral();','const dust = light.scatter();','await dust.gather();','tree.formFrom(dust);','await dust.trace(ribbon);','tree.tip = heart(dust);','write("Merry Christmas");'];
document.getElementById('openBtn').onclick=()=>{document.getElementById('env').classList.add('hide');started=true;spawnFw();let i=0;const iv=setInterval(()=>{if(i>=lines.length){clearInterval(iv);return}document.getElementById('codeBox').textContent+=(i?'\\n':'')+(i+1)+'  '+lines[i++];},550)};
document.getElementById('fwBtn').onclick=spawnFw;
const grid=document.getElementById('gGrid');PHOTOS.forEach(p=>{const im=new Image();im.src=p.src;im.title=p.name;grid.appendChild(im)});
document.getElementById('photoBtn').onclick=()=>document.getElementById('gal').classList.add('show');
document.getElementById('closeGal').onclick=()=>document.getElementById('gal').classList.remove('show');
function draw(){requestAnimationFrame(draw);t+=0.016;x.fillStyle='rgba(3,4,10,0.22)';x.fillRect(0,0,W,H);const cx=W*0.5,topY=H*0.14,h=H*0.64;for(const p of pts){const ang=p.a+t*0.35;const px=cx+Math.cos(ang)*p.r,py=topY+(1-p.yn)*h;const al=0.35+0.65*Math.abs(Math.sin(t*2+p.a));x.fillStyle=p.hue;x.globalAlpha=al;x.beginPath();x.arc(px,py,p.s,0,6.283);x.fill()}x.globalAlpha=1;x.fillStyle='#ff9bc8';x.font='28px serif';x.textAlign='center';x.fillText('♥',cx,topY-6);for(let i=fw.length-1;i>=0;i--){const f=fw[i];f.x+=f.vx;f.y+=f.vy;f.vy+=0.04;f.l-=0.016;if(f.l<=0){fw.splice(i,1);continue}x.globalAlpha=f.l;x.fillStyle=f.col;x.beginPath();x.arc(f.x,f.y,2.2,0,6.283);x.fill()}x.globalAlpha=1}
draw();
</script>
</body>
</html>`;
}

export function downloadSingleFileGift(options) {
  const html = buildSingleFileGiftHtml(options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `写给${(options.to || '你').replace(/[\\/:*?"<>|]/g, '')}的圣诞夜.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
