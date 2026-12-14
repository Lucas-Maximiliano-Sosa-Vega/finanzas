-- =============================================================================
-- Súper app: hábitos, entrenamiento y nutrición
--
-- Todo es por usuario (RLS): varias personas pueden usar la misma app y cada
-- una ve solo sus datos. Las FK no comprueban propiedad, así que los triggers
-- *_integrity impiden apuntar a filas de otro usuario.
--
-- Hábitos
--   habits          qué quieres hacer (meta, unidad, botones rápidos, días)
--   habit_logs      cada toque suma una cantidad a un día (deshacer = borrar el último)
--   habit_days      nota del día y "saltar hoy" (no rompe la racha)
--   daily_checkins  ánimo y energía del día
-- Entrenamiento
--   exercises → routines → routine_exercises (plan por día de la semana)
--   workouts → workout_sets (lo que hiciste: peso × repeticiones)
--   body_weights    peso corporal por día
-- Nutrición
--   nutrition_goals metas de kcal y macros
--   foods           tus alimentos guardados
--   meal_entries    lo que comiste (copia de los valores por porción)
--
-- Días de la semana: 0 = lunes … 6 = domingo (igual que la app).
-- =============================================================================

-- =============================================================================
-- Hábitos
-- =============================================================================
create table public.habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  emoji       text not null default '✅' check (char_length(emoji) between 1 and 16),
  color       text not null default '#3b82f6' check (color ~ '^#[0-9a-fA-F]{6}$'),
  -- null = hábito de marcar (hecho / no hecho, meta 1)
  unit        text check (char_length(unit) between 1 and 16),
  target      numeric(10,2) not null default 1 check (target > 0),
  -- Botones rápidos: +250, +500…
  steps       numeric(10,2)[] not null default '{1}',
  -- at_least = llegar a la meta · at_most = no pasarse (p. ej. café ≤ 2)
  goal        text not null default 'at_least' check (goal in ('at_least', 'at_most')),
  days        smallint[] not null default '{0,1,2,3,4,5,6}',
  time_of_day text not null default 'any' check (time_of_day in ('any', 'morning', 'afternoon', 'night')),
  position    integer not null default 0,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint habits_days_valid check (days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(days) > 0),
  constraint habits_steps_valid check (cardinality(steps) between 1 and 4 and 0 < all (steps))
);

create index habits_user_idx on public.habits (user_id, position);

create table public.habit_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id   uuid not null references public.habits (id) on delete cascade,
  day        date not null default current_date,
  amount     numeric(10,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index habit_logs_user_day_idx  on public.habit_logs (user_id, day);
create index habit_logs_habit_day_idx on public.habit_logs (habit_id, day);

create table public.habit_days (
  habit_id   uuid not null references public.habits (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  note       text check (char_length(note) <= 500),
  skipped    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (habit_id, day)
);

create index habit_days_user_day_idx on public.habit_days (user_id, day);

create table public.daily_checkins (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  mood       smallint check (mood between 1 and 5),
  energy     smallint check (energy between 1 and 5),
  note       text check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create function public.enforce_habit_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.habits where id = new.habit_id and user_id = new.user_id) then
    raise exception 'Hábito inválido';
  end if;
  return new;
end;
$$;

create trigger habit_logs_integrity
  before insert or update of habit_id, user_id on public.habit_logs
  for each row execute function public.enforce_habit_owner();

create trigger habit_days_integrity
  before insert or update of habit_id, user_id on public.habit_days
  for each row execute function public.enforce_habit_owner();

-- Total por hábito y día (una sola consulta para rachas e historial).
create function public.habit_totals(p_from date, p_to date)
returns table (habit_id uuid, day date, total numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select l.habit_id, l.day, sum(l.amount)
  from public.habit_logs l
  where l.user_id = (select auth.uid()) and l.day between p_from and p_to
  group by l.habit_id, l.day;
$$;

-- =============================================================================
-- Entrenamiento
-- =============================================================================
create table public.exercises (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  muscle     text not null default 'otro' check (muscle in (
    'pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'piernas', 'gluteos', 'core', 'cardio', 'full', 'otro'
  )),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  days       smallint[] not null default '{}',
  color      text not null default '#f97316' check (color ~ '^#[0-9a-fA-F]{6}$'),
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  constraint routines_days_valid check (days <@ '{0,1,2,3,4,5,6}'::smallint[])
);

create index routines_user_idx on public.routines (user_id, position);

create table public.routine_exercises (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id  uuid not null references public.routines (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  position    integer not null default 0,
  target_sets smallint not null default 3 check (target_sets between 1 and 20),
  target_reps smallint not null default 10 check (target_reps between 1 and 300),
  created_at  timestamptz not null default now()
);

create index routine_exercises_routine_idx  on public.routine_exercises (routine_id, position);
create index routine_exercises_exercise_idx on public.routine_exercises (exercise_id);

create table public.workouts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day         date not null default current_date,
  routine_id  uuid references public.routines (id) on delete set null,
  name        text not null check (char_length(name) between 1 and 60),
  notes       text check (char_length(notes) <= 500),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  created_at  timestamptz not null default now()
);

create index workouts_user_day_idx on public.workouts (user_id, day desc);
create index workouts_routine_idx  on public.workouts (routine_id);

create table public.workout_sets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id  uuid not null references public.workouts (id) on delete cascade,
  -- restrict: no se borra un ejercicio con historial (protege tus récords).
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  weight      numeric(6,2) not null default 0 check (weight >= 0 and weight < 1000),
  reps        smallint not null check (reps between 1 and 999),
  is_warmup   boolean not null default false,
  created_at  timestamptz not null default now()
);

create index workout_sets_workout_idx  on public.workout_sets (workout_id, created_at);
create index workout_sets_exercise_idx on public.workout_sets (exercise_id, created_at desc);
create index workout_sets_user_idx     on public.workout_sets (user_id, created_at desc);

create table public.body_weights (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  weight     numeric(5,2) not null check (weight between 20 and 400),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create function public.enforce_routine_exercise_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.routines where id = new.routine_id and user_id = new.user_id)
     or not exists (select 1 from public.exercises where id = new.exercise_id and user_id = new.user_id) then
    raise exception 'Rutina o ejercicio inválido';
  end if;
  return new;
end;
$$;

create trigger routine_exercises_integrity
  before insert or update of routine_id, exercise_id, user_id on public.routine_exercises
  for each row execute function public.enforce_routine_exercise_owner();

create function public.enforce_workout_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.routine_id is not null
     and not exists (select 1 from public.routines where id = new.routine_id and user_id = new.user_id) then
    raise exception 'Rutina inválida';
  end if;
  return new;
end;
$$;

create trigger workouts_integrity
  before insert or update of routine_id, user_id on public.workouts
  for each row execute function public.enforce_workout_owner();

create function public.enforce_workout_set_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.workouts where id = new.workout_id and user_id = new.user_id)
     or not exists (select 1 from public.exercises where id = new.exercise_id and user_id = new.user_id) then
    raise exception 'Entrenamiento o ejercicio inválido';
  end if;
  return new;
end;
$$;

create trigger workout_sets_integrity
  before insert or update of workout_id, exercise_id, user_id on public.workout_sets
  for each row execute function public.enforce_workout_set_owner();

-- =============================================================================
-- Nutrición
-- =============================================================================
create table public.nutrition_goals (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  kcal       integer not null default 2200 check (kcal between 800 and 8000),
  protein_g  integer not null default 150 check (protein_g between 0 and 600),
  carbs_g    integer not null default 250 check (carbs_g between 0 and 1500),
  fat_g      integer not null default 70 check (fat_g between 0 and 400),
  updated_at timestamptz not null default now()
);

create table public.foods (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  serving    text not null default '1 porción' check (char_length(serving) between 1 and 40),
  kcal       numeric(7,1) not null default 0 check (kcal >= 0),
  protein    numeric(6,1) not null default 0 check (protein >= 0),
  carbs      numeric(6,1) not null default 0 check (carbs >= 0),
  fat        numeric(6,1) not null default 0 check (fat >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.meal_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null default current_date,
  meal       text not null check (meal in ('desayuno', 'almuerzo', 'merienda', 'cena', 'snack')),
  name       text not null check (char_length(name) between 1 and 80),
  serving    text check (char_length(serving) <= 40),
  servings   numeric(5,2) not null default 1 check (servings > 0 and servings <= 50),
  -- Valores por porción (copiados del alimento: editar el alimento no cambia el pasado).
  kcal       numeric(7,1) not null default 0 check (kcal >= 0),
  protein    numeric(6,1) not null default 0 check (protein >= 0),
  carbs      numeric(6,1) not null default 0 check (carbs >= 0),
  fat        numeric(6,1) not null default 0 check (fat >= 0),
  created_at timestamptz not null default now()
);

create index meal_entries_user_day_idx on public.meal_entries (user_id, day);

-- =============================================================================
-- Row Level Security: cada usuario, lo suyo
-- =============================================================================
alter table public.habits            enable row level security;
alter table public.habit_logs        enable row level security;
alter table public.habit_days        enable row level security;
alter table public.daily_checkins    enable row level security;
alter table public.exercises         enable row level security;
alter table public.routines          enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.workouts          enable row level security;
alter table public.workout_sets      enable row level security;
alter table public.body_weights      enable row level security;
alter table public.nutrition_goals   enable row level security;
alter table public.foods             enable row level security;
alter table public.meal_entries      enable row level security;

create policy "habits: propios" on public.habits for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "habit_logs: propios" on public.habit_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "habit_days: propios" on public.habit_days for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "daily_checkins: propios" on public.daily_checkins for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "exercises: propios" on public.exercises for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "routines: propias" on public.routines for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "routine_exercises: propios" on public.routine_exercises for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workouts: propios" on public.workouts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workout_sets: propias" on public.workout_sets for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "body_weights: propios" on public.body_weights for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "nutrition_goals: propias" on public.nutrition_goals for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "foods: propios" on public.foods for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meal_entries: propias" on public.meal_entries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
