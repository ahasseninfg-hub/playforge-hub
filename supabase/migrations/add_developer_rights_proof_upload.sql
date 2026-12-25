insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'developer-rights-proofs',
  'developer-rights-proofs',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']::text[];

grant insert on storage.objects to anon, authenticated;
grant select, delete on storage.objects to authenticated;

drop policy if exists "Public can upload developer rights proof images" on storage.objects;
create policy "Public can upload developer rights proof images"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'developer-rights-proofs'
    and name ~ '^proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
  );

drop policy if exists "Support inbox admins can read developer rights proof images" on storage.objects;
create policy "Support inbox admins can read developer rights proof images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'developer-rights-proofs'
    and public.can_access_support_tickets()
  );

drop policy if exists "Support inbox admins can delete developer rights proof images" on storage.objects;
create policy "Support inbox admins can delete developer rights proof images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'developer-rights-proofs'
    and public.can_access_support_tickets()
  );

alter table public.support_tickets
  add column if not exists proof_image_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_proof_image_path_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_proof_image_path_check
      check (
        proof_image_path is null
        or proof_image_path ~ '^proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$'
      );
  end if;
end;
$$;

grant update (proof_image_path) on public.support_tickets to authenticated;
grant delete on public.support_tickets to authenticated;

drop policy if exists "Support inbox admins can delete tickets" on public.support_tickets;
create policy "Support inbox admins can delete tickets"
  on public.support_tickets for delete to authenticated
  using (public.can_access_support_tickets());

drop function if exists public.submit_developer_rights_request(text, text, text, text, text, text, text, text, text, text);

create or replace function public.submit_developer_rights_request(
  p_game_name_or_url text,
  p_game_page_url text,
  p_submission_id text,
  p_requested_action text,
  p_playforge_username text,
  p_contact_email text,
  p_ownership_proof text,
  p_proof_image_path text,
  p_additional_notes text,
  p_honeypot text,
  p_language text
)
returns void
language plpgsql
security definer
set search_path = public, storage, pg_temp
as $$
declare
  game_name text := btrim(coalesce(p_game_name_or_url, ''));
  game_page_url text := nullif(btrim(coalesce(p_game_page_url, '')), '');
  submission_id text := nullif(btrim(coalesce(p_submission_id, '')), '');
  requested_action text := coalesce(p_requested_action, '');
  playforge_username text := nullif(btrim(coalesce(p_playforge_username, '')), '');
  contact_email text := lower(btrim(coalesce(p_contact_email, '')));
  ownership_proof text := nullif(btrim(coalesce(p_ownership_proof, '')), '');
  proof_image_path text := btrim(coalesce(p_proof_image_path, ''));
  additional_notes text := btrim(coalesce(p_additional_notes, ''));
  v_language text := case when p_language = 'ar' then 'ar' else 'en' end;
  request_prefix text;
  action_label text;
  ticket_details text;
begin
  if nullif(btrim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'Invalid request.';
  end if;
  if char_length(game_name) not between 1 and 500 then
    raise exception 'Enter a game name or PlayForge Hub game URL.';
  end if;
  if requested_action not in ('claim', 'remove') then
    raise exception 'Choose a valid requested action.';
  end if;
  if requested_action = 'remove' then
    playforge_username := null;
  end if;
  if char_length(contact_email) > 320
     or contact_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid official contact email.';
  end if;
  if char_length(coalesce(ownership_proof, '')) > 500 then
    raise exception 'The optional ownership link or note must be 500 characters or fewer.';
  end if;
  if char_length(additional_notes) > 500 then
    raise exception 'Additional notes must be 500 characters or fewer.';
  end if;
  if playforge_username is not null and char_length(playforge_username) > 80 then
    raise exception 'PlayForge Hub username must be 80 characters or fewer.';
  end if;
  if game_page_url is not null and (char_length(game_page_url) > 1000 or game_page_url !~* '^https?://[^[:space:]]+$') then
    raise exception 'The PlayForge Hub page URL is invalid.';
  end if;
  if submission_id is not null and submission_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'The submission ID is invalid.';
  end if;
  if proof_image_path !~ '^proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$' then
    raise exception 'A valid ownership proof screenshot is required.';
  end if;
  if not exists (
    select 1
    from storage.objects object
    where object.bucket_id = 'developer-rights-proofs'
      and object.name = proof_image_path
  ) then
    raise exception 'The ownership proof screenshot could not be found.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(contact_email, 0));
  if exists (
    select 1
    from public.support_tickets ticket
    where lower(ticket.email) = contact_email
      and ticket.created_at > now() - interval '10 minutes'
      and (
        ticket.details like '[Developer Rights - %'
        or ticket.details like '[حقوق المطورين - %'
      )
  ) then
    raise exception 'Please wait before submitting another Developer Rights request.';
  end if;

  request_prefix := case
    when v_language = 'ar' and requested_action = 'claim' then '[حقوق المطورين - نقل ملكية]'
    when v_language = 'ar' then '[حقوق المطورين - طلب إزالة]'
    when requested_action = 'claim' then '[Developer Rights - Claim]'
    else '[Developer Rights - Removal]'
  end;
  action_label := case
    when v_language = 'ar' and requested_action = 'claim' then 'نقل ملكية الصفحة إلى حسابي'
    when v_language = 'ar' then 'حذف اللعبة من الموقع'
    when requested_action = 'claim' then 'Claim page ownership (transfer to my account)'
    else 'Request game removal'
  end;

  ticket_details := request_prefix || E'\n'
    || case when v_language = 'ar' then 'اسم اللعبة أو رابط صفحة PlayForge Hub: ' else 'Game Name/PlayForge Hub URL: ' end || game_name || E'\n'
    || case when game_page_url is null then '' else (case when v_language = 'ar' then 'رابط صفحة PlayForge Hub: ' else 'PlayForge Hub Page URL: ' end || game_page_url || E'\n') end
    || case when submission_id is null then '' else (case when v_language = 'ar' then 'معرّف الإرسال: ' else 'Submission ID: ' end || submission_id || E'\n') end
    || case when v_language = 'ar' then 'الإجراء المطلوب: ' else 'Requested Action: ' end || action_label || E'\n'
    || case when requested_action <> 'claim' or playforge_username is null then '' else (case when v_language = 'ar' then 'اسم مستخدم PlayForge Hub: ' else 'PlayForge Hub Username: ' end || playforge_username || E'\n') end
    || case when v_language = 'ar' then 'البريد الرسمي للتواصل: ' else 'Official Contact Email: ' end || contact_email || E'\n'
    || case when v_language = 'ar' then 'إثبات الملكية: صورة لوحة تحكم مرفقة' else 'Ownership Proof: private dashboard screenshot attached' end
    || case when ownership_proof is null then '' else E'\n' || case when v_language = 'ar' then 'رابط أو ملاحظة إضافية: ' else 'Extra Link or Note: ' end || ownership_proof end
    || case when additional_notes = '' then '' else E'\n' || case when v_language = 'ar' then 'ملاحظات إضافية: ' else 'Additional Notes: ' end || additional_notes end;

  insert into public.support_tickets (name, email, ticket_type, details, proof_image_path)
  values (
    left(request_prefix || case when requested_action = 'claim' and playforge_username is not null then ' · ' || playforge_username else '' end, 120),
    contact_email,
    'complaint',
    ticket_details,
    proof_image_path
  );
end;
$$;

revoke all on function public.submit_developer_rights_request(text, text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_developer_rights_request(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';