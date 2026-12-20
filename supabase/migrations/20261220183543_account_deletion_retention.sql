-- Account deletion: financial records are kept for accounting but detached from the person.
alter table public.transactions alter column account_id drop not null;
alter table public.transactions drop constraint transactions_account_id_fkey;
alter table public.transactions
  add constraint transactions_account_id_fkey foreign key (account_id) references auth.users(id) on delete set null;
