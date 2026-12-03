-- Grupos de chat: el filtro de malas palabras también en los grupos, y las denuncias de un mensaje de grupo
-- llegan con su propio tipo y el pastor lo puede borrar (normas de Apple 1.2).

drop trigger if exists bad_words on public.group_messages;
create trigger bad_words before insert or update of body on public.group_messages for each row execute function public.reject_bad_words();

alter table public.content_reports drop constraint if exists content_reports_kind_check;
alter table public.content_reports add constraint content_reports_kind_check
  check (kind in ('comment', 'prayer', 'ministry_message', 'announcement', 'profile', 'church_chat', 'outing_chat', 'group_message'));

create or replace function public.resolve_report(p_report uuid, p_remove boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.is_staff() then raise exception 'Solo el pastor o la secretaría'; end if;
  select * into r from public.content_reports where id = p_report and church_id = public.current_church_id();
  if r.id is null then raise exception 'No existe la denuncia'; end if;
  if p_remove then
    if r.kind = 'comment' then delete from public.daily_comments where id = r.target_id and church_id = r.church_id;
    elsif r.kind = 'prayer' then delete from public.prayer_requests where id = r.target_id and church_id = r.church_id;
    elsif r.kind = 'ministry_message' then delete from public.ministry_messages where id = r.target_id and church_id = r.church_id;
    elsif r.kind = 'announcement' then delete from public.announcements where id = r.target_id and church_id = r.church_id;
    elsif r.kind = 'church_chat' then delete from public.church_chat_messages where id = r.target_id and church_id = r.church_id;
    elsif r.kind = 'outing_chat' then delete from public.outing_chat_messages where id = r.target_id and church_id = r.church_id;
    elsif r.kind = 'group_message' then delete from public.group_messages where id = r.target_id and church_id = r.church_id;
    end if;
  end if;
  update public.content_reports set status = case when p_remove then 'removed' else 'kept' end, resolved_by = auth.uid(), resolved_at = now()
  where church_id = r.church_id and kind = r.kind and target_id = r.target_id and status = 'open';
end $$;
grant execute on function public.resolve_report(uuid, boolean) to authenticated;
