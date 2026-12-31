// Motor puro: sin React ni cámara. Entrada: landmarks de MediaPipe Pose (33 puntos) + tiempo en ms.
                                                                  
                                                              
                                                               
                   
                                  
                                       
                                 

// Índices izquierdos [hombro, codo, muñeca, cadera, rodilla, tobillo]; el lado derecho es +1.
const LEFT = [11, 13, 15, 23, 25, 27];
const CFG = {
  pushup: { joint: [0, 1, 2], up: 155, down: 95, line: true },
  squat: { joint: [3, 4, 5], up: 160, down: 100, line: false },
  situp: { joint: [0, 3, 4], up: 125, down: 70, line: false },
}         ;
const MIN_VIS = 0.6, MIN_REP_MS = 600, HYST = 15, LINE_MIN = 155, ALPHA = 0.5;

export function angle(a       , b       , c       )         {
  const d = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x));
  return (d > Math.PI ? 2 * Math.PI - d : d) * 180 / Math.PI;
}

export class RepEngine {
  count = 0;
  holdMs = 0;
          ex          ;
          ready = false;
          rep                                                      = null;
          smooth                = null;
          last                = null;
  constructor(ex          ) { this.ex = ex; }

  // Los landmarks deben venir en píxeles (x*ancho, y*alto) para que el ángulo no se deforme.
  push(lm         , t        )          {
    const vis = (off        , ids          ) => Math.min(...ids.map(i => lm[LEFT[i] + off]?.visibility ?? 0));
    const cfg = this.ex === 'plank' ? null : CFG[this.ex];
    const ids           = cfg ? [...cfg.joint, ...(cfg.line ? [3, 5] : [])] : [0, 3, 5];
    const off = vis(0, ids) >= vis(1, ids) ? 0 : 1;
    const dt = this.last === null ? 0 : Math.min(t - this.last, 200);
    this.last = t;
    if (vis(off, ids) < MIN_VIS) {
      const lost = this.rep !== null;
      this.rep = null; this.ready = false; this.smooth = null; this.last = null;
      return lost ? [{ type: 'discard', reason: 'oculto' }] : [];
    }
    const p = (i        ) => lm[LEFT[i] + off];
    const straight = () => angle(p(0), p(3), p(5)) >= LINE_MIN;
    if (!cfg) {
      if (!straight()) return [];
      this.holdMs += dt;
      return [{ type: 'hold', ms: this.holdMs }];
    }
    const raw = angle(p(cfg.joint[0]), p(cfg.joint[1]), p(cfg.joint[2]));
    const a = this.smooth = this.smooth === null ? raw : ALPHA * raw + (1 - ALPHA) * this.smooth;
    if (!this.rep) {
      if (a >= cfg.up) this.ready = true;
      else if (this.ready && a < cfg.up - HYST) this.rep = { start: t, min: a, bad: cfg.line && !straight() };
      return [];
    }
    this.rep.min = Math.min(this.rep.min, a);
    if (cfg.line && !straight()) this.rep.bad = true;
    if (a < cfg.up) return [];
    const { start, min, bad } = this.rep;
    this.rep = null;
    const reason                = t - start < MIN_REP_MS ? 'rapida' : min > cfg.down ? 'rango' : bad ? 'postura' : null;
    return reason ? [{ type: 'discard', reason }] : [{ type: 'rep', count: ++this.count }];
  }
}
