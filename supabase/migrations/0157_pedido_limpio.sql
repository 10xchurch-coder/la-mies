-- Si alguien que pidió entrar después entra con el QR o el código, su pedido deja de aparecer como pendiente.
create or replace function public.join_requests_pending()
returns table (id uuid, display_name text, phone text, email text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.display_name, r.phone, u.email::text, r.created_at
  from church_join_requests r join auth.users u on u.id = r.user_id
  left join profiles p on p.id = r.user_id
  where public.has_perm('personas.editar') and r.church_id = public.current_church_id() and r.status = 'pendiente'
    and p.church_id is null
  order by r.created_at
$$;
