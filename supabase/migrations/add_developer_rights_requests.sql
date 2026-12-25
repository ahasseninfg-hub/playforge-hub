create index if not exists support_tickets_email_created_idx
  on public.support_tickets (lower(email), created_at desc);

drop policy if exists "Public can submit support tickets" on public.support_tickets;
create policy "Public can submit support tickets"
  on public.support_tickets for insert to anon, authenticated
  with check (
    status = 'new'
    and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    and length(trim(details)) between 1 and 5000
    and details !~* '^\[(developer rights|حقوق المطورين)'
  );

create or replace function public.submit_developer_rights_request(
  p_game_name_or_url text,
  p_game_page_url text,
  p_submission_id text,
  p_requested_action text,
  p_playforge_username text,
  p_contact_email text,
  p_ownership_proof text,
  p_additional_notes text,
  p_honeypot text,
  p_language text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  game_name text := btrim(coalesce(p_game_name_or_url, ''));
  game_page_url text := nullif(btrim(coalesce(p_game_page_url, '')), '');
  submission_id text := nullif(btrim(coalesce(p_submission_id, '')), '');
  requested_action text := coalesce(p_requested_action, '');
  playforge_username text := nullif(btrim(coalesce(p_playforge_username, '')), '');
  contact_email text := lower(btrim(coalesce(p_contact_email, '')));
  ownership_proof text := btrim(coalesce(p_ownership_proof, ''));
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
  if char_length(ownership_proof) not between 5 and 1000 then
    raise exception 'Ownership proof must be between 5 and 1000 characters.';
  end if;
  if char_length(additional_notes) > 500 then
    raise exception 'Additional notes must be 500 characters or fewer.';
  end if;
  if playforge_username is not null and char_length(playforge_username) > 80 then
    raise exception 'PlayForge username must be 80 characters or fewer.';
  end if;
  if game_page_url is not null and (char_length(game_page_url) > 1000 or game_page_url !~* '^https?://[^[:space:]]+$') then
    raise exception 'The PlayForge Hub page URL is invalid.';
  end if;
  if submission_id is not null and submission_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'The submission ID is invalid.';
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
    || case when v_language = 'ar' then 'اسم اللعبة أو رابطها: ' else 'Game Name/URL: ' end || game_name || E'\n'
    || case when game_page_url is null then '' else (case when v_language = 'ar' then 'رابط صفحة PlayForge Hub: ' else 'PlayForge Hub Page URL: ' end || game_page_url || E'\n') end
    || case when submission_id is null then '' else (case when v_language = 'ar' then 'معرّف الإرسال: ' else 'Submission ID: ' end || submission_id || E'\n') end
    || case when v_language = 'ar' then 'الإجراء المطلوب: ' else 'Requested Action: ' end || action_label || E'\n'
    || case when requested_action <> 'claim' or playforge_username is null then '' else (case when v_language = 'ar' then 'اسم مستخدم PlayForge Hub: ' else 'PlayForge Hub Username: ' end || playforge_username || E'\n') end
    || case when v_language = 'ar' then 'البريد الرسمي للتواصل: ' else 'Official Contact Email: ' end || contact_email || E'\n'
    || case when v_language = 'ar' then 'إثبات الملكية: ' else 'Ownership Proof: ' end || ownership_proof
    || case when additional_notes = '' then '' else E'\n' || case when v_language = 'ar' then 'ملاحظات إضافية: ' else 'Additional Notes: ' end || additional_notes end;

  insert into public.support_tickets (name, email, ticket_type, details)
  values (
    left(request_prefix || case when requested_action = 'claim' and playforge_username is not null then ' · ' || playforge_username else '' end, 120),
    contact_email,
    'complaint',
    ticket_details
  );
end;
$$;

revoke all on function public.submit_developer_rights_request(text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_developer_rights_request(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';