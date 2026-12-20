// Repartir turnos por igual (solo lógica, se prueba sola).
/**
 * Arma los turnos de un mes repartiendo a la gente del ministerio por igual: en cada fecha, cada tarea va a quien
 * menos veces sirvió (y que no sirva dos tareas el mismo día). Solo lógica, para poder probarla sola.
 */
export function planDuties(opts: { dates: string[]; tasks: string[]; people: string[]; already?: Record<string, number> }): { on_date: string; task: string; person: string }[] {
  const count = new Map(opts.people.map((p) => [p, opts.already?.[p] ?? 0]));
  const out: { on_date: string; task: string; person: string }[] = [];
  let turn = 0;
  for (const d of opts.dates) {
    const used = new Set<string>();
    for (const t of opts.tasks) {
      const pick = [...opts.people]
        .filter((p) => !used.has(p))
        .sort((a, b) => (count.get(a)! - count.get(b)!) || ((opts.people.indexOf(a) - turn + opts.people.length) % opts.people.length) - ((opts.people.indexOf(b) - turn + opts.people.length) % opts.people.length))[0];
      if (!pick) continue;
      used.add(pick);
      count.set(pick, count.get(pick)! + 1);
      out.push({ on_date: d, task: t, person: pick });
    }
    turn++;
  }
  return out;
}
