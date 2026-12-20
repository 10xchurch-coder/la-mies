// Turnos de servicio: todo lo que la iglesia tiene cargado para las próximas semanas (ministerios y clases),
// confirmar el propio turno, avisar que no se puede y pedir el cambio a otro hermano.
import { supabase, errorMessage } from './supabase';
import { classSchedule, listMinistries, listSchoolClasses } from './api';
import { isoDate, addDays } from './format';
import type { ClassRow, ClassSchedule, Ministry } from '@/types';

export type DutyFull = {
  id: string; ministry_id: string; on_date: string; task: string; arrive_time: string | null; note: string | null;
  profile_id: string | null; contact_id: string | null; status: 'pendiente' | 'confirmado' | 'no_puede';
  who: string;
};
export type SwapAsk = { id: string; duty_id: string; from_profile: string; from_name: string; duty: DutyFull | null };
export type ServingData = {
  ministries: Ministry[]; duties: DutyFull[]; classes: ClassRow[]; schedule: ClassSchedule[];
  names: Map<string, string>; asks: SwapAsk[];
};

export async function loadServing(me: string, weeks = 10): Promise<ServingData> {
  const from = isoDate(new Date());
  const to = isoDate(addDays(new Date(), weeks * 7));
  const [ministries, dutiesR, classes, schedule, asksR] = await Promise.all([
    listMinistries(),
    supabase.from('duties').select('id, ministry_id, on_date, task, arrive_time, note, profile_id, contact_id, status, profile:profile_id(display_name), contact:contact_id(name)')
      .gte('on_date', from).lte('on_date', to).order('on_date'),
    listSchoolClasses().catch(() => [] as ClassRow[]),
    classSchedule(null, from, to).catch(() => [] as ClassSchedule[]),
    supabase.from('duty_swaps').select('id, duty_id, from_profile, from:from_profile(display_name)').eq('to_profile', me).eq('state', 'pedido'),
  ]);
  if (dutiesR.error) throw new Error(errorMessage(dutiesR.error));
  type Raw = Omit<DutyFull, 'who'> & { profile?: { display_name: string | null } | null; contact?: { name: string | null } | null };
  const duties = ((dutiesR.data ?? []) as unknown as Raw[]).map(({ profile, contact, ...d }) => ({ ...d, who: contact?.name ?? profile?.display_name ?? '' }));
  // Los nombres de quien da clase (si tiene cuenta y no ficha).
  const ids = [...new Set(schedule.flatMap((s) => [s.teacher_id, s.helper_id]).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabase.from('profiles').select('id, display_name').in('id', ids);
    for (const p of (data ?? []) as { id: string; display_name: string | null }[]) names.set(p.id, p.display_name ?? '');
  }
  type RawAsk = { id: string; duty_id: string; from_profile: string; from?: { display_name: string | null } | null };
  const asksRaw = (asksR.data ?? []) as unknown as RawAsk[];
  // El turno pedido puede no estar en la lista (si es más adelante): se busca aparte.
  const missing = asksRaw.map((a) => a.duty_id).filter((id) => !duties.some((d) => d.id === id));
  let extra: DutyFull[] = [];
  if (missing.length) {
    const { data } = await supabase.from('duties').select('id, ministry_id, on_date, task, arrive_time, note, profile_id, contact_id, status').in('id', missing);
    extra = ((data ?? []) as Omit<DutyFull, 'who'>[]).map((d) => ({ ...d, who: '' }));
  }
  const asks = asksRaw.map((a) => ({ id: a.id, duty_id: a.duty_id, from_profile: a.from_profile, from_name: a.from?.display_name ?? '', duty: duties.find((d) => d.id === a.duty_id) ?? extra.find((d) => d.id === a.duty_id) ?? null }));
  return { ministries, duties, classes, schedule, names, asks };
}

export async function confirmDuty(id: string, ok: boolean): Promise<void> {
  const { error } = await supabase.rpc('duty_confirm', { p_duty: id, p_ok: ok });
  if (error) throw new Error(errorMessage(error));
}
export async function askSwap(duty: string, to: string): Promise<void> {
  const { error } = await supabase.rpc('duty_ask_swap', { p_duty: duty, p_to: to });
  if (error) throw new Error(errorMessage(error));
}
export async function answerSwap(id: string, yes: boolean): Promise<void> {
  const { error } = await supabase.rpc('duty_answer_swap', { p_swap: id, p_yes: yes });
  if (error) throw new Error(errorMessage(error));
}

export { planDuties } from './servirPlan';
