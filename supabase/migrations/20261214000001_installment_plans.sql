-- =============================================================================
-- Compras en cuotas
--
-- Una compra en cuotas con tarjeta se guarda como un plan + una fila en
-- `transactions` por cada cuota, con su fecha futura. Así:
--   · el saldo de la tarjeta (suma de todos los movimientos) refleja la deuda
--     total de la compra y la línea disponible baja de una vez, como en el banco;
--   · el gasto del 50/30/20 de cada ciclo cuenta solo la cuota de ese mes.
-- Borrar el plan borra todas sus cuotas.
-- =============================================================================

create table public.installment_plans (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id   uuid not null references public.accounts (id) on delete restrict,
  category_id  uuid not null references public.categories (id) on delete restrict,
  description  text not null check (char_length(description) between 1 and 200),
  total_amount numeric(14,2) not null check (total_amount > 0),
  installments smallint not null check (installments between 2 and 60),
  first_on     date not null,
  created_at   timestamptz not null default now()
);

create index installment_plans_user_idx on public.installment_plans (user_id, first_on desc);

alter table public.installment_plans enable row level security;

create policy "installment_plans: propios"
  on public.installment_plans for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Cuenta y categoría deben ser del mismo usuario (las FK no lo comprueban).
create function public.enforce_installment_plan_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.categories where id = new.category_id and user_id = new.user_id and kind = 'expense') then
    raise exception 'Categoría inválida';
  end if;
  if not exists (select 1 from public.accounts where id = new.account_id and user_id = new.user_id) then
    raise exception 'Cuenta inválida';
  end if;
  return new;
end;
$$;

create trigger installment_plans_integrity
  before insert or update of category_id, account_id, user_id on public.installment_plans
  for each row execute function public.enforce_installment_plan_integrity();

-- Cada cuota es un movimiento enlazado a su plan.
alter table public.transactions
  add column plan_id         uuid references public.installment_plans (id) on delete cascade,
  add column installment_no  smallint check (installment_no is null or installment_no >= 1);

create index transactions_plan_idx on public.transactions (plan_id) where plan_id is not null;

notify pgrst, 'reload schema';
