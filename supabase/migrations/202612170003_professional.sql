-- Keep existing data and constraints. Expand only the allowed professional fields.
create or replace function filler_private.valid_profile(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare item record; c jsonb; seen text[] := '{}';
begin
  if jsonb_typeof(p) <> 'object' or octet_length(p::text)>65536 then return false; end if;
  for item in select * from jsonb_each(p) loop
    if item.key='custom' then
      if jsonb_typeof(item.value)<>'array' or jsonb_array_length(item.value)>40 then return false; end if;
      for c in select value from jsonb_array_elements(item.value) loop
        if jsonb_typeof(c)<>'object' or not (c ?& array['label','value']) or c - 'label' - 'value' <> '{}'::jsonb
           or jsonb_typeof(c->'label')<>'string' or jsonb_typeof(c->'value')<>'string'
           or length(trim(c->>'label')) not between 1 and 160 or length(trim(c->>'value')) not between 1 and 1500
           or lower(trim(c->>'label'))=any(seen) then return false; end if;
        seen:=array_append(seen,lower(trim(c->>'label')));
      end loop;
    elsif item.key not in ('fullName','firstName','lastName','birth','gender','email','phone','address','city','state','postal','country','school','college','university','course','degree','year','academic','skills','experience','position','portfolio','linkedin','github','certifications','projects')
      or jsonb_typeof(item.value)<>'string' or length(trim(p->>item.key)) not between 1 and 1500 then return false;
    end if;
  end loop;
  if p ? 'phone' and ((p->>'phone') !~ '^[+]?[0-9 .()-]{6,24}$' or length(regexp_replace(p->>'phone','[^0-9]','','g'))>15) then return false; end if;
  return (p-'phone')::text !~* '(password|passphrase|passcode|one.time|verification.code|authenticat|payment|bank.account|credit.card|debit.card|card.number|secret|api.key|bearer |token|private.key|social.security|passport|\m(otp|cvv|cvc|pin|ssn|iban|pwd|totp|mfa|2fa)\M|([0-9][ -]?){12,}|[0-9]{3}-[0-9]{2}-[0-9]{4})';
end $$;
