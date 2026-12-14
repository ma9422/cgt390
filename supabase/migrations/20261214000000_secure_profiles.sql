create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  phone text,
  birthday date,
  address1 text,
  address2 text,
  city text,
  state text,
  postal_code text,
  email_updates boolean not null default true,
  sms_updates boolean not null default false,
  constraint profiles_first_name_check
    check (char_length(btrim(first_name)) between 1 and 50),
  constraint profiles_last_name_check
    check (char_length(btrim(last_name)) between 1 and 50),
  constraint profiles_phone_check
    check (phone is null or char_length(phone) <= 25),
  constraint profiles_postal_code_check
    check (postal_code is null or char_length(postal_code) <= 12),
  constraint profiles_address1_check
    check (address1 is null or char_length(address1) <= 100),
  constraint profiles_address2_check
    check (address2 is null or char_length(address2) <= 100),
  constraint profiles_city_check
    check (city is null or char_length(city) <= 100),
  constraint profiles_state_check
    check (state is null or char_length(state) <= 100)
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles
  for select
  using (auth.uid() = id);

create policy "Users can insert their own profile"
  on public.profiles
  for insert
  with check (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  first_name text;
  last_name text;
begin
  first_name := coalesce(nullif(btrim(new.raw_user_meta_data->>'first_name'), ''), 'Member');
  last_name := coalesce(nullif(btrim(new.raw_user_meta_data->>'last_name'), ''), 'Styled');

  insert into public.profiles (id, first_name, last_name)
  values (new.id, first_name, last_name);

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
grant execute on function public.handle_new_user() to authenticated;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
