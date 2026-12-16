import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

// Run the actual deployment SQL against PostgreSQL, with stand-ins for
// Supabase's preinstalled schemas, request identity and storage path helper.
test('private snapshots and files cannot be read or changed by another account', async () => {
  const db = new PGlite()
  const a = '00000000-0000-4000-a000-000000000001'
  const b = '00000000-0000-4000-b000-000000000002'
  const exec = async (sql: string) => {
    await db.exec(sql)
  }
  const count = async (sql: string) => (await db.query(sql)).rows.length
  try {
    await exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'),('${b}');
      create function auth.uid() returns uuid language sql stable as
      $$ select current_setting('test.uid', true)::uuid $$;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean);
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      create function storage.foldername(text) returns text[] language sql immutable as
      $$ select (string_to_array($1,'/'))[1:-1+array_length(string_to_array($1,'/'),1)] $$;
      grant usage on schema auth,storage to anon,authenticated;
      grant select,insert,update,delete on storage.objects to anon,authenticated;
    `)
    const setup = await readFile('supabase/setup.sql', 'utf8')
    await exec(setup)
    await exec(setup)
    assert.equal(await count("select * from storage.buckets where id='pocalume' and not public"), 1)
    await exec(`set role authenticated;set test.uid='${a}'`)
    const insert = (id: string) => `insert into public.pocalume_libraries values ('${id}',1,'{}','{}')`
    const upload = (id: string) => `insert into storage.objects values ('pocalume','${id}/photo/original')`
    await exec(insert(a))
    await exec(upload(a))
    assert.equal(await count('select * from storage.objects'), 1)
    assert.equal(
      await count('update public.pocalume_libraries set revision=2 where revision=1 returning revision'),
      1,
    )
    assert.equal(
      await count('update public.pocalume_libraries set revision=2 where revision=1 returning revision'),
      0,
    )
    await assert.rejects(exec(insert(b)), /row-level security/)
    await assert.rejects(exec(upload(b)), /row-level security/)
    await exec(`set test.uid='${b}'`)
    assert.equal(await count('select * from public.pocalume_libraries'), 0)
    assert.equal(await count('select * from storage.objects'), 0)
    assert.equal(await count('delete from storage.objects returning name'), 0)
    assert.equal(await count('update public.pocalume_libraries set revision=3 returning revision'), 0)
    await exec(insert(b))
    await exec(upload(b))
    assert.equal(await count('select * from public.pocalume_libraries'), 1)
    assert.equal(await count('delete from storage.objects returning name'), 1)
    await exec('reset role;set role anon')
    await assert.rejects(exec('select * from public.pocalume_libraries'), /permission denied/)
    assert.equal(await count('select * from storage.objects'), 0)
    await exec('reset role')
    assert.equal(await count('select * from storage.objects'), 1)
  } finally {
    await db.close()
  }
})
