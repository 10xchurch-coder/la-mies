-- Dos planes más: la Biblia en un año con un salmo por día, y con un capítulo de Proverbios por día.
alter table public.bible_plans drop constraint if exists bible_plans_plan_check;
alter table public.bible_plans add constraint bible_plans_plan_check
  check (plan in ('new30', 'new90', 'new180', 'bible', 'psalms', 'chrono', 'nt', 'ot', 'bible_psalm', 'bible_proverb'));
