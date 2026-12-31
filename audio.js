// Cola sin encimarse. `play` se conecta a expo-speech o a clips locales y resuelve al terminar.
export class AudioQueue {
          queue                                       = [];
          busy = false;
          play                                 ;
  constructor(play                                 ) { this.play = play; }
  say(text        , priority = 0) {
    if (priority === 0) this.queue = this.queue.filter(q => q.priority > 0); // conteos viejos caducan
    this.queue.push({ text, priority });
    this.queue.sort((a, b) => b.priority - a.priority);
    void this.drain();
  }
          async drain() {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length) await this.play(this.queue.shift() .text).catch(() => {});
    this.busy = false;
  }
}
