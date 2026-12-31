import { RepEngine } from './engine.js';
import { rankFor, xpFor, train } from './game.js';
import { AudioQueue } from './audio.js';
const $ = id => document.getElementById(id);
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const WHY = { rango: 'Recorrido incompleto', postura: 'Endereza la cadera', rapida: 'Demasiado rápido', oculto: 'No te veo completo' };
const fresh = { xp: 0, streak: { days: 0, rest: 0, lastDay: 0 }, best: {}, sessions: [] };
let data = fresh;
try { data = JSON.parse(localStorage.getItem('cuartel')) || fresh; } catch {}
const audio = new AudioQueue(text => new Promise(done => {
  const u = new SpeechSynthesisUtterance(text); u.lang = 'es-MX';
  u.onend = u.onerror = done; setTimeout(done, 4000); speechSynthesis.speak(u);
}));
let model, stream, engine, lock, running = false, discarded = 0, lastRun = 0, slow = 0;

function home() {
  $('home').textContent = `${rankFor(data.xp)} · ${data.xp} XP · Racha ${data.streak.days} · Descansos ${data.streak.rest}`;
}
async function start() {
  $('go').disabled = true;
  audio.say('Prepárate', 1);
  try {
    $('msg').textContent = 'Cargando…';
    if (!model) {
      const { PoseLandmarker, FilesetResolver } = await import(CDN + '/vision_bundle.mjs');
      model = await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(CDN + '/wasm'),
        { baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', numPoses: 1 });
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
    $('v').srcObject = stream; await $('v').play();
    lock = await navigator.wakeLock?.request('screen').catch(() => null);
  } catch (e) {
    stream?.getTracks().forEach(t => t.stop());
    $('msg').textContent = 'No se pudo iniciar: revisa el permiso de cámara y la conexión. ' + e.message;
    $('go').disabled = false; return;
  }
  engine = new RepEngine($('ex').value); discarded = 0; slow = 0; lastRun = 0; running = true;
  for (const id of ['v', 'n', 'stop']) $(id).hidden = false;
  $('go').hidden = true; $('ex').disabled = true; $('n').textContent = '0'; $('msg').textContent = 'Colócate';
  requestAnimationFrame(loop);
}
function loop(t) {
  if (!running) return;
  requestAnimationFrame(loop);
  const gap = t - lastRun, v = $('v');
  if (gap < 50) return; // máximo ~20 FPS para no calentar
  slow = lastRun && gap > 125 ? slow + 1 : 0; lastRun = t;
  if (slow > 30) return stop('Pausa: el teléfono va lento. Deja que se enfríe.');
  const lm = model.detectForVideo(v, t).landmarks[0];
  if (!lm || ![11, 12].some(i => lm[i].visibility > 0.6)) $('msg').textContent = 'No te veo completo';
  const px = lm ? lm.map(p => ({ x: p.x * v.videoWidth, y: p.y * v.videoHeight, visibility: p.visibility }))
    : Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  for (const e of engine.push(px, t)) {
    if (e.type === 'rep') { $('n').textContent = e.count; $('msg').textContent = '✓ Válida'; audio.say(String(e.count)); }
    if (e.type === 'hold') { $('n').textContent = Math.floor(e.ms / 1000); $('msg').textContent = 'Sostén'; }
    if (e.type === 'discard') { discarded++; $('msg').textContent = WHY[e.reason]; audio.say(WHY[e.reason], 1); }
  }
}
function stop(note) {
  if (!running) return;
  running = false;
  stream.getTracks().forEach(t => t.stop()); lock?.release();
  const ex = $('ex').value, value = ex === 'plank' ? Math.floor(engine.holdMs / 1000) : engine.count;
  const xp = xpFor(engine.count, engine.holdMs);
  if (value > 0) {
    const now = new Date();
    data.xp += xp;
    data.streak = train(data.streak, Math.floor((now - now.getTimezoneOffset() * 60000) / 86400000));
    data.best[ex] = Math.max(value, data.best[ex] || 0);
    data.sessions.push({ id: crypto.randomUUID(), at: now.toISOString(), ex, value, discarded });
    try { localStorage.setItem('cuartel', JSON.stringify(data)); } catch {}
  }
  for (const id of ['v', 'n', 'stop']) $(id).hidden = true;
  $('go').hidden = false; $('go').disabled = false; $('ex').disabled = false; home();
  $('msg').textContent = `${note ? note + ' ' : ''}${value} ${ex === 'plank' ? 's' : 'válidas'} · ${discarded} descartadas · +${xp} XP`;
  audio.say('Serie terminada', 1);
}
function share() {
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }), g = c.getContext('2d');
  g.fillStyle = '#0B0D0C'; g.fillRect(0, 0, 1080, 1920); g.textAlign = 'center';
  const line = (s, y, size, color = '#F4F6F4') => { g.font = `800 ${size}px system-ui`; g.fillStyle = color; g.fillText(s, 540, y); };
  line('CUARTEL · PASE DE SERVICIO', 220, 48, '#FFB020'); line(rankFor(data.xp), 500, 140); line(`${data.xp} XP`, 620, 72, '#FFB020');
  [['Flexiones', 'pushup'], ['Sentadillas', 'squat'], ['Abdominales', 'situp'], ['Plancha (s)', 'plank']]
    .forEach(([name, k], i) => line(`${name}: ${data.best[k] || 0}`, 880 + i * 130, 64));
  line(`Racha: ${data.streak.days} días`, 1600, 72, '#35E08A');
  c.toBlob(async blob => {
    const file = new File([blob], 'pase.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
    Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'pase.png' }).click();
  });
}
$('go').onclick = start; $('stop').onclick = () => stop(); $('share').onclick = share;
document.addEventListener('visibilitychange', () => { if (document.hidden) stop('Pausa.'); });
navigator.serviceWorker?.register('sw.js');
home();
