-- Documents that the academy requests (ADR-0014, ADR-0033, ADR-0036, L87, L88): the two lists of
-- the admin, who reads and changes each file, one file for each document, the private buckets,
-- the deletions, and what happens when an athlete or a coach leaves.
begin;
create extension if not exists pgtap with schema extensions;

select plan(128);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000087' || k)::uuid, 'doc-' || k || '@test.local'
from unnest(array['aa', 'ab', 'b1', 'b2', 'b3', 'c1', 'c2']) k;

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor) values
  ('00000000-0000-0000-0000-0000000087aa', 'admin', 'docadmin', 'Ada', 'Admin', 'CC', '870001', false),
  ('00000000-0000-0000-0000-0000000087ab', 'admin', 'docadminoff', 'Ana', 'Inactiva', 'CC', '870002', false),
  ('00000000-0000-0000-0000-0000000087b1', 'athlete', 'docathlete', 'Bea', 'Atleta', 'TI', '870003', true),
  ('00000000-0000-0000-0000-0000000087b2', 'athlete', 'docother', 'Berta', 'Otra', 'TI', '870004', true),
  ('00000000-0000-0000-0000-0000000087b3', 'athlete', 'docretired', 'Bruna', 'Retirada', 'TI', '870005', true),
  ('00000000-0000-0000-0000-0000000087c1', 'coach', 'doccoach', 'Carla', 'Coach', 'CC', '870006', false),
  ('00000000-0000-0000-0000-0000000087c2', 'coach', 'doccoachtwo', 'Celia', 'Coach', 'CC', '870007', false);

update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where id = '00000000-0000-0000-0000-0000000087ab';
update public.profiles set status = 'retired', status_reason_kind = 'other', status_reason = 'Prueba'
where id = '00000000-0000-0000-0000-0000000087b3';

-- Carla teaches Bea. Celia teaches the same level in another group, without Bea.
with grp as (
  insert into public.groups (name, discipline_id, levels, recreational, coach_id)
  select g.name, d.id, '{2}'::smallint[], false, g.coach
  from public.disciplines d,
       (values ('Documentos uno', '00000000-0000-0000-0000-0000000087c1'::uuid),
               ('Documentos dos', '00000000-0000-0000-0000-0000000087c2'::uuid)) g (name, coach)
  where d.name = 'Gimnasia artística'
  returning id, name, discipline_id
), enrollment as (
  insert into public.enrollments (athlete_id, discipline_id, modality, level)
  select '00000000-0000-0000-0000-0000000087b1', discipline_id, 'competitive', 2 from grp where name = 'Documentos uno'
)
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
select '00000000-0000-0000-0000-0000000087b1', id, '2026-01-01' from grp where name = 'Documentos uno';

create function pg_temp.athlete(k text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000087' || k)::uuid;
$$;
create function pg_temp.file(k text, n integer, ext text default 'pdf') returns text language sql immutable as $$
  select '00000000-0000-0000-0000-0000000087' || k || '/' || lpad(n::text, 8, '0') || '-1111-4111-8111-111111111111.' || ext;
$$;
create function pg_temp.request(r text) returns uuid language sql stable as $$
  select id from public.requested_documents where audience::text || ' ' || name = r;
$$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.athlete(k), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.visible_files() returns integer language sql as $$
  select count(*)::integer from storage.objects where bucket_id = 'documents';
$$;
create function pg_temp.visible_rows() returns integer language sql as $$
  select count(*)::integer from public.documents;
$$;

insert into storage.objects (bucket_id, name, metadata)
select 'documents', f.path, jsonb_build_object('mimetype', f.type, 'size', f.size, 'eTag', '"abc"')
from (values
  (pg_temp.file('b1', 1), 'application/pdf', 200000),
  (pg_temp.file('b1', 2, 'webp'), 'image/webp', 90000),
  (pg_temp.file('b1', 3), 'application/pdf', 150000),
  (pg_temp.file('b1', 4), 'application/pdf', 10485761),
  (pg_temp.file('b2', 1), 'application/pdf', 300000),
  (pg_temp.file('b2', 2), 'application/pdf', 300000),
  (pg_temp.file('b3', 1), 'application/pdf', 300000),
  (pg_temp.file('c1', 1), 'application/pdf', 250000),
  (pg_temp.file('c1', 2), 'application/pdf', 260000),
  (pg_temp.file('c2', 1), 'application/pdf', 270000)
) f (path, type, size);

-- ---------------------------------------------------------------------------
-- Buckets and grants
-- ---------------------------------------------------------------------------

select results_eq(
  $$select id, public, allowed_mime_types, file_size_limit from storage.buckets
    where id in ('documents', 'document-inbox') order by id$$,
  $$values ('document-inbox', false, array['application/pdf', 'image/webp', 'image/jpeg'], 10485760::bigint),
           ('documents', false, array['application/pdf', 'image/webp', 'image/jpeg'], 10485760::bigint)$$,
  'both buckets are private, PDF, WebP or JPEG, up to 10 MB'
);
select ok(not has_table_privilege('anon', 'public.' || t, 'select'), 'anon does not read ' || t)
from unnest(array['documents', 'requested_documents']) t;
select ok(not has_table_privilege('authenticated', 'public.' || t, w), 'no direct ' || w || ' in ' || t)
from unnest(array['documents', 'requested_documents']) t, unnest(array['insert', 'update', 'delete']) w;
select ok(not has_function_privilege('anon', f, 'execute'), 'anon cannot execute ' || f)
from unnest(array[
  'public.save_requested_document(uuid, public.app_role, text)', 'public.set_requested_document_active(uuid, boolean)',
  'public.list_requested_documents(public.app_role)', 'public.save_document(uuid, uuid, text, boolean)',
  'public.delete_document(uuid)', 'public.delete_documents_of(uuid)',
  'public.delete_all_documents(public.app_role, integer)', 'public.document_totals(public.app_role)',
  'public.list_documents(public.app_role, text[], timestamptz, integer)',
  'public.leftover_document_files(integer)', 'public.run_document_cleanup()'
]) f;
select ok(not has_function_privilege('authenticated', f, 'execute'), 'a signed-in person cannot execute ' || f)
from unnest(array[
  'public.leftover_document_files(integer)', 'public.run_document_cleanup()',
  'public.audit_documents(text, text, uuid, jsonb)', 'public.manages_documents_of(uuid)'
]) f;

-- ---------------------------------------------------------------------------
-- The two lists of the admin
-- ---------------------------------------------------------------------------

set local role authenticated;
select pg_temp.act_as(k) from unnest(array['b1']) k;
select throws_ok(
  $$select public.save_requested_document(null, 'athlete', 'Mío')$$, '42501', null, 'an athlete does not change what is asked'
);
select pg_temp.act_as('c1');
select throws_ok(
  $$select public.save_requested_document(null, 'coach', 'Mío')$$, '42501', null, 'nor does a coach'
);
select pg_temp.act_as('ab');
select throws_ok(
  $$select public.save_requested_document(null, 'athlete', 'Mío')$$, '42501', null, 'nor an inactive admin'
);
select pg_temp.act_as('aa');
select is(
  public.save_requested_document(null, 'athlete', '  Certificado   medico '), '{"status": "saved"}'::jsonb,
  'an admin asks a document of the athletes'
);
select is(
  public.save_requested_document(pg_temp.request('athlete Certificado medico'), null, 'Certificado médico') ->> 'status',
  'saved', 'corrects its name'
);
select is(
  public.save_requested_document(null, 'athlete', 'CERTIFICADO MÉDICO'), '{"status": "exists", "active": true}'::jsonb,
  'and the same document is not asked twice'
);
select is(
  public.save_requested_document(null, 'coach', 'Certificado médico') ->> 'status', 'saved',
  'the list of the coaches is another one'
);
select public.save_requested_document(null, 'athlete', n) from unnest(array['Autorización de imagen', 'Carnet viejo']) n;
select public.save_requested_document(null, 'coach', 'Hoja de vida');
select is(
  public.save_requested_document(pg_temp.request('athlete Carnet viejo'), null, 'autorización de imagen') ->> 'status',
  'exists', 'a correction cannot repeat a name either'
);
select throws_ok(
  $$select public.save_requested_document(null, 'athlete', '  ')$$, '23514', null, 'a document has a name'
);
select throws_ok(
  $$select public.save_requested_document(null, 'admin', 'De admin')$$, '23514', null, 'nothing is asked of the admins'
);
select is(
  public.save_requested_document(gen_random_uuid(), null, 'Otro'), '{"status": "not_found"}'::jsonb,
  'one that does not exist is not corrected'
);
select ok(public.set_requested_document_active(pg_temp.request('athlete Carnet viejo'), false), 'an admin stops asking for one');
select is(
  public.save_requested_document(null, 'athlete', 'Carnet viejo'), '{"status": "exists", "active": false}'::jsonb,
  'which keeps its place in the list'
);
select ok(not public.set_requested_document_active(gen_random_uuid(), false), 'and learns of one that does not exist');
select pg_temp.act_as('b1');
select throws_ok(
  $$select public.set_requested_document_active(pg_temp.request('athlete Carnet viejo'), true)$$, '42501', null,
  'an athlete does not ask for it again'
);
select is((select count(*)::integer from public.requested_documents), 5, 'she reads what is asked');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.athlete('b3'), 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.requested_documents), 0, 'without an active account nobody does');
reset role;

-- ---------------------------------------------------------------------------
-- The inbox: she leaves files for herself, an admin for anybody, nobody reads
-- ---------------------------------------------------------------------------

set local role authenticated;
select pg_temp.act_as('b1');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('document-inbox', pg_temp.file('b1', 50))$$,
  'an athlete leaves a file in her folder of the inbox'
);
select pg_temp.act_as('c1');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('document-inbox', pg_temp.file('c1', 50))$$, 'and so does a coach'
);
select pg_temp.act_as('b1');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('document-inbox', pg_temp.file('b2', 50))$$,
  '42501', null, 'but not in the folder of another athlete'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('documents', pg_temp.file('b1', 51))$$,
  '42501', null, 'nor where the checked files are'
);
select is(
  (select count(*)::integer from storage.objects where bucket_id = 'document-inbox'), 0,
  'she cannot read the inbox, not even her own file'
);
select pg_temp.act_as('c1');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('document-inbox', pg_temp.file('b1', 52))$$,
  '42501', null, 'her coach cannot upload for her'
);
select pg_temp.act_as('ab');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('document-inbox', pg_temp.file('b1', 53))$$,
  '42501', null, 'an inactive admin cannot upload'
);
select pg_temp.act_as('aa');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('document-inbox', pg_temp.file('b1', 54))$$,
  'an active admin leaves a file for an athlete'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('documents', pg_temp.file('b1', 55))$$,
  '42501', null, 'and cannot write where the checked files are either'
);
select is(
  (select count(*)::integer from storage.objects where bucket_id = 'document-inbox'), 0, 'an admin does not read the inbox'
);

-- ---------------------------------------------------------------------------
-- Delivering
-- ---------------------------------------------------------------------------

select pg_temp.act_as('b1');
select is(pg_temp.visible_files(), 0, 'a checked file without its row cannot be opened');
select is(
  public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b1', 1)),
  '{"status": "saved", "replaced": null}'::jsonb, 'an athlete delivers a requested document'
);
select results_eq(
  $$select request_id, mime_type, size_bytes, checksum, uploaded_by from public.documents$$,
  $$values (pg_temp.request('athlete Certificado médico'), 'application/pdf', 200000::bigint, '"abc"', pg_temp.athlete('b1'))$$,
  'with what Storage says of the file'
);
select is(
  public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b1', 3)),
  '{"status": "exists"}'::jsonb, 'a second file for the same document asks first'
);
select is((select path from public.documents), pg_temp.file('b1', 1), 'and nothing changes');
select is(
  public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b1', 3), true),
  jsonb_build_object('status', 'saved', 'replaced', pg_temp.file('b1', 1)),
  'confirmed, it takes its place and answers the file that is no longer used'
);
select results_eq(
  $$select name from storage.objects where bucket_id = 'documents'$$,
  $$select pg_temp.file('b1', 3)$$, 'only the file of today can be opened'
);
select throws_ok(
  $$select public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b1', 99), true)$$,
  '23514', null, 'a replacement without its file fails'
);
select is((select path from public.documents), pg_temp.file('b1', 3), 'and the previous one stays');
select is(
  public.save_document(pg_temp.athlete('b1'), r, pg_temp.file('b1', 1)) ->> 'status', 'not_requested', 'she cannot deliver ' || w
)
from (values
  (gen_random_uuid(), 'what is not in the list'),
  (null, 'a file for nothing'),
  (pg_temp.request('athlete Carnet viejo'), 'what is no longer asked'),
  (pg_temp.request('coach Hoja de vida'), 'what is asked of the coaches')
) x (r, w);
select throws_ok(
  $$select public.save_document(pg_temp.athlete('b2'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b2', 1))$$,
  '42501', null, 'she cannot deliver for another athlete'
);
select throws_ok(
  $$select public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('b2', 1))$$,
  '23514', null, 'nor take the file of another athlete'
);
select throws_ok(
  $$select public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('b1', 4))$$,
  '23514', null, 'nor one over the maximum of the settings'
);
select throws_ok(
  $$select public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('b1', 3))$$,
  '23505', null, 'nor the same file twice'
);
select throws_ok(
  $$insert into public.documents (owner_id, request_id, path, mime_type, size_bytes)
    values (pg_temp.athlete('b1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('b1', 1), 'application/pdf', 1)$$,
  '42501', null, 'nor write the table directly'
);

select pg_temp.act_as('c1');
select throws_ok(
  $$select public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('b1', 2, 'webp'))$$,
  '42501', null, 'her coach cannot deliver for her'
);
select is(
  public.save_document(pg_temp.athlete('c1'), pg_temp.request('coach Hoja de vida'), pg_temp.file('c1', 1)) ->> 'status',
  'saved', 'a coach delivers what is asked of the coaches'
);
select is(
  public.save_document(pg_temp.athlete('c1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('c1', 2)) ->> 'status',
  'not_requested', 'and not what is asked of the athletes'
);
select pg_temp.act_as('ab');
select throws_ok(
  $$select public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('b1', 2, 'webp'))$$,
  '42501', null, 'an inactive admin cannot deliver'
);
select pg_temp.act_as('aa');
select is(
  public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Autorización de imagen'), pg_temp.file('b1', 2, 'webp')) ->> 'status',
  'saved', 'an admin delivers for any athlete'
);
select is(
  public.save_document(pg_temp.athlete('b2'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b2', 1)) ->> 'status',
  'saved', 'each athlete has hers of the same document'
);
select is(
  public.save_document(pg_temp.athlete('c2'), pg_temp.request('coach Certificado médico'), pg_temp.file('c2', 1)) ->> 'status',
  'saved', 'and for a coach too'
);
select is(
  public.save_document(pg_temp.athlete('b3'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b3', 1)) ->> 'status',
  'not_found', 'a retired athlete delivers nothing'
);
select is(
  public.save_document(pg_temp.athlete('aa'), pg_temp.request('coach Hoja de vida'), pg_temp.file('c1', 2)) ->> 'status',
  'not_found', 'and nothing is asked of an admin'
);
reset role;
select throws_ok(
  $$insert into public.documents (owner_id, request_id, path, mime_type, size_bytes)
    values (pg_temp.athlete('b1'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b1', 1), 'application/pdf', 1)$$,
  '23505', null, 'not even the server keeps two files for one document'
);
set local role authenticated;
select pg_temp.act_as('aa');

-- ---------------------------------------------------------------------------
-- Reading: rows and files say the same for everybody
-- ---------------------------------------------------------------------------

select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '5 5', 'an active admin reads them all');
select is(public.document_totals('athlete'), '{"documents": 3, "people": 2}'::jsonb, 'and how many there are of the athletes');
select is(public.document_totals('coach'), '{"documents": 2, "people": 2}'::jsonb, 'and of the coaches');
select results_eq(
  $$select name, active, delivered, files from public.list_requested_documents('athlete')$$,
  $$values ('Autorización de imagen', true, 1, 1), ('Certificado médico', true, 2, 2), ('Carnet viejo', false, 0, 0)$$,
  'each list says how many delivered each document, with the ones no longer asked at the end'
);
select ok(
  (select bool_and(people = (select count(*) from public.profiles where role = 'coach' and status = 'active'))
   from public.list_requested_documents('coach')), 'out of the active people it is asked of'
);
select results_eq(
  $$select name, owner_name, by_academy from public.list_documents('athlete', '{medico}') order by owner_name$$,
  $$values ('Certificado médico', 'Bea Atleta', false), ('Certificado médico', 'Berta Otra', true)$$,
  'the delivered files are found without accents, say which ones the academy uploaded, and leave out the coaches'
);
select results_eq(
  $$select owner_name from public.list_documents('athlete', array['CERTIFICADO', 'otra'])$$, $$values ('Berta Otra')$$,
  'every word has to match, in the document or in the person'
);
select is((select count(*)::integer from public.list_documents('athlete', '{}', now() + interval '1 day')), 0, 'and it filters by date');
select is((select count(*)::integer from public.list_documents('athlete', '{}', null, 1)), 1, 'and by how many');
select pg_temp.act_as('b1');
select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '2 2', 'an athlete reads only hers, also the ones of the admin');
select pg_temp.act_as('b2');
select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '1 1', 'another athlete reads only hers');
select pg_temp.act_as('c1');
select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '3 3', 'a coach reads her own and the ones of the athletes of her group');
select is((select count(*)::integer from public.documents where owner_id = pg_temp.athlete('c2')), 0, 'and none of another coach');
select pg_temp.act_as('c2');
select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '1 1', 'a coach of another group of the same level reads only her own');
select is((select count(*)::integer from public.list_documents('athlete')), 0, 'also through the list');
select pg_temp.act_as('ab');
select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '0 0', 'an inactive admin reads none');
set local role anon;
select is(pg_temp.visible_files(), 0, 'without a session no file opens');

-- ---------------------------------------------------------------------------
-- No longer asked
-- ---------------------------------------------------------------------------

set local role authenticated;
select pg_temp.act_as('aa');
select public.set_requested_document_active(pg_temp.request('athlete Certificado médico'), false);
select is(pg_temp.visible_rows(), 5, 'when a document is no longer asked, the delivered files stay');
select pg_temp.act_as('b1');
select is(
  public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b1', 1), true) ->> 'status',
  'not_requested', 'and they are not replaced'
);
select is(pg_temp.visible_rows(), 2, 'their owner still reads them');
select pg_temp.act_as('aa');
select public.set_requested_document_active(pg_temp.request('athlete Certificado médico'), true);

-- ---------------------------------------------------------------------------
-- Deleting
-- ---------------------------------------------------------------------------

create temp table doc on commit drop as
select d.id, d.owner_id, r.name from public.documents d join public.requested_documents r on r.id = d.request_id;
grant select on doc to public;

select pg_temp.act_as('b1');
select is(
  public.delete_document((select id from doc where owner_id = pg_temp.athlete('b2'))), null, 'an athlete cannot delete one of another'
);
select pg_temp.act_as('c1');
select is(public.delete_document((select id from doc where name = 'Autorización de imagen')), null, 'her coach cannot delete hers');
select is(
  public.delete_document((select id from doc where owner_id = pg_temp.athlete('c2'))), null, 'nor one of another coach'
);
select throws_ok($$select public.delete_documents_of(pg_temp.athlete('b1'))$$, '42501', null, 'nor all of them');
select pg_temp.act_as('b1');
select throws_ok(
  $$select public.delete_documents_of(pg_temp.athlete('b1'))$$, '42501', null, 'deleting all at once is of the admin'
);
select throws_ok($$select public.delete_all_documents('athlete', 3)$$, '42501', null, 'and so is deleting the ones of everybody');
select is(
  public.delete_document((select id from doc where name = 'Autorización de imagen')),
  pg_temp.file('b1', 2, 'webp'), 'she deletes one of hers and gets its file'
);
select is(public.delete_document((select id from doc where name = 'Autorización de imagen')), null, 'again, it is not there any more');
select pg_temp.act_as('aa');
select is(public.delete_all_documents('athlete', 3), null, 'if the count is not the confirmed one');
select is(pg_temp.visible_rows(), 4, 'nothing is deleted');
select is(public.delete_documents_of(pg_temp.athlete('b2')), array[pg_temp.file('b2', 1)], 'the admin deletes all of one athlete');
select is(public.delete_documents_of(pg_temp.athlete('b2')), '{}'::text[], 'with none left there is nothing to do');
select public.save_document(pg_temp.athlete('b2'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b2', 2));
select is(cardinality(public.delete_all_documents('athlete', 2)), 2, 'the admin deletes the ones of every athlete');
select is(pg_temp.visible_files(), 2, 'and the ones of the coaches stay');

-- ---------------------------------------------------------------------------
-- Inactiva, Retirada, and a coach who leaves
-- ---------------------------------------------------------------------------

select public.save_document(pg_temp.athlete('b1'), pg_temp.request('athlete Certificado médico'), pg_temp.file('b1', 1));
reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where id = pg_temp.athlete('b1');
set local role authenticated;
select pg_temp.act_as('aa');
select is(pg_temp.visible_rows(), 3, 'an inactive athlete keeps her documents');
select is((select sum(delivered)::integer from public.list_requested_documents('athlete')), 0, 'but does not count as one who delivered');
select pg_temp.act_as('b1');
select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '0 0', 'she does not read them while she is out');
select pg_temp.act_as('c1');
select is(pg_temp.visible_rows() || ' ' || pg_temp.visible_files(), '1 1', 'and her coach reads only her own');
reset role;
update public.profiles set status = 'retired' where id = pg_temp.athlete('b1');
select is(
  (select count(*)::integer from public.documents where owner_id = pg_temp.athlete('b1')), 0, 'when she is retired they are deleted at once'
);
update public.profiles set status = 'retired', status_reason_kind = 'other', status_reason = 'Prueba'
where id = pg_temp.athlete('c2');
set local role authenticated;
select pg_temp.act_as('c2');
select is(pg_temp.visible_rows(), 0, 'a coach who is taken out reads nothing');
select pg_temp.act_as('aa');
select is(
  (select count(*)::integer from public.documents where owner_id = pg_temp.athlete('c2')), 1, 'but her documents stay, for the admin'
);
select is(public.delete_coach(pg_temp.athlete('c2')) ->> 'status', 'groups', 'a coach with groups is not deleted');
reset role;
delete from public.groups where coach_id = pg_temp.athlete('c2');
set local role authenticated;
select pg_temp.act_as('aa');
select is(public.delete_coach(pg_temp.athlete('c2')) ->> 'status', 'deleted', 'the account of a coach without history');
select is((select count(*)::integer from public.documents where owner_id = pg_temp.athlete('c2')), 0, 'goes with its documents');
reset role;

-- ---------------------------------------------------------------------------
-- Audit and leftovers
-- ---------------------------------------------------------------------------

select results_eq(
  $$select action, entity_id, details, actor_id from public.audit_log
    where entity = 'documents' and action <> 'document.uploaded' order by id$$,
  $$values
    ('document.replaced', pg_temp.athlete('b1')::text, '{"name": "Certificado médico", "size_bytes": 150000}'::jsonb, pg_temp.athlete('b1')),
    ('document.deleted', pg_temp.athlete('b1')::text, '{"name": "Autorización de imagen"}', pg_temp.athlete('b1')),
    ('person.documents_deleted', pg_temp.athlete('b2')::text, '{"count": 1}', pg_temp.athlete('aa')),
    ('documents.all_deleted', null, '{"audience": "athlete", "count": 2, "people": 2}', pg_temp.athlete('aa')),
    ('person.documents_deleted', pg_temp.athlete('b1')::text, '{"count": 1, "reason": "retired"}', pg_temp.athlete('c1'))$$,
  'every change is audited with who did it, and the bulk ones with the count'
);
select results_eq(
  $$select action, details from public.audit_log
    where entity = 'requested_documents' and action <> 'requested_document.created' order by id$$,
  $$values
    ('requested_document.renamed', '{"name": "Certificado médico", "previous": "Certificado medico"}'::jsonb),
    ('requested_document.deactivated', '{"name": "Carnet viejo", "audience": "athlete"}'),
    ('requested_document.deactivated', '{"name": "Certificado médico", "audience": "athlete"}'),
    ('requested_document.activated', '{"name": "Certificado médico", "audience": "athlete"}')$$,
  'and so are the lists'
);
select is(
  (select count(*)::integer from public.leftover_document_files() l where l.path like '%-0000-0000000087%'), 0,
  'a file of the last hour may still be in use'
);
update storage.objects set created_at = now() - interval '2 hours'
where name in (pg_temp.file('b1', 1), pg_temp.file('b1', 50));
select results_eq(
  $$select bucket, path from public.leftover_document_files() l where l.path like '%-0000-0000000087%' order by bucket$$,
  $$values ('document-inbox', pg_temp.file('b1', 50)), ('documents', pg_temp.file('b1', 1))$$,
  'after an hour the job finds the unfinished uploads and the files without a row'
);
select is(
  (select schedule from cron.job where jobname = 'document-cleanup'), '23 * * * *', 'and it runs every hour'
);

select * from finish();
rollback;
