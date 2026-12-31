export const RANKS = [['Recluta', 0], ['Cadete', 400], ['Centinela', 1200], ['Vanguardia', 5000],
  ['Comando', 10000], ['Élite', 20000], ['Leyenda', 40000]]         ;
export const rankFor = (xp        ) => [...RANKS].reverse().find(r => xp >= r[1]) [0];
export const xpFor = (reps        , holdMs        ) => reps * 10 + Math.floor(holdMs / 1000) * 2;

                                                                      // lastDay: días desde epoch, hora local
export function train(s        , day        )         {
  if (day <= s.lastDay) return s;
  const missed = day - s.lastDay - 1;
  const keep = s.days > 0 && missed <= s.rest;
  const days = keep ? s.days + 1 : 1;
  let rest = keep ? s.rest - missed : 0;
  if (days % 5 === 0) rest = Math.min(rest + 1, 2); // 1 descanso cada 5 días, máximo 2
  return { days, rest, lastDay: day };
}
