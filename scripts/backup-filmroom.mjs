// Run from a private Vercel-linked directory, outside the public checkout.
// Only FilmRoom tables belong in this export. Other apps use the same database.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { gzipSync, gunzipSync } from 'node:zlib';

process.umask(0o077);
const home = resolve(process.cwd());
const directory = join(home, 'Backups');
const tables = ['users','teams','team_members','players','film_sessions','points','notes',
  'active_viewers','leagues','league_members','seasons','athletes','point_revisions','attendance'];
const options = { encoding: 'utf8', stdio: ['ignore','pipe','pipe'], timeout: 180000, maxBuffer: 128*1024*1024 };
const files = () => readdirSync(directory).filter(name => /^filmroom-auto-\d{8}T\d{6}Z\.sql\.gz$/.test(name)).sort().reverse();
let stage = 'initialization';
function backup() {
  if (JSON.parse(readFileSync('.vercel/project.json','utf8')).projectName !== 'film-room') throw Error();
  mkdirSync(directory,{recursive:true,mode:0o700});
  chmodSync(directory,0o700);
  const newest=files()[0];
  if (process.argv.includes('--if-stale') && newest && Date.now()-statSync(join(directory,newest)).mtimeMs<22*3600000) return;
  const temp=mkdtempSync(join(home,'.backup-'));
  try {
    stage='Vercel production connection';
    const file=join(temp,'production.env');
    execFileSync('vercel',['env','pull',file,'--environment','production','--yes'],options);
    const url=new URL(parseEnv(readFileSync(file,'utf8')).DATABASE_URL);
    unlinkSync(file);
    if(!url.hostname.endsWith('.neon.tech'))throw Error();
    const env={...process.env,PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),
      PGHOST:url.hostname.replace('-pooler.','.'),PGPORT:url.port||'5432',PGDATABASE:decodeURIComponent(url.pathname.slice(1)),
      PGSSLMODE:'verify-full',PGSSLROOTCERT:'system',PGCONNECT_TIMEOUT:'15'};
    stage='scoped PostgreSQL export';
    const dump=execFileSync('pg_dump',['--no-owner','--no-acl','--column-inserts','--rows-per-insert=50',
      '--strict-names','--lock-wait-timeout=10s',...tables.map(t=>'--table=public.'+t)],{...options,env});
    stage='dump verification';
    const created=Array.from(dump.matchAll(/^CREATE TABLE public\.([a-z_]+) /gm),m=>m[1]);
    if(created.length!==tables.length||tables.some(t=>!created.includes(t))||!dump.includes('PostgreSQL database dump complete'))throw Error();
    const enumSql=execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-c',`SELECT 'CREATE TYPE public."NoteVisibility" AS ENUM (' || string_agg(quote_literal(enumlabel), ', ' ORDER BY enumsortorder) || ');' FROM pg_enum WHERE enumtypid='public."NoteVisibility"'::regtype`],{...options,env});
    if(!enumSql.startsWith('CREATE TYPE'))throw Error();
    const contents=Buffer.from(enumSql+dump);
    const timestamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
    const name='filmroom-auto-'+timestamp+'.sql.gz';
    const pending=join(temp,name);
    writeFileSync(pending,gzipSync(contents));
    if(!gunzipSync(readFileSync(pending)).equals(contents))throw Error();
    renameSync(pending,join(directory,name));
    console.log(name,created.length,'tables, SHA-256 of SQL',createHash('sha256').update(contents).digest('hex'));
    stage='retention';
    for(const old of files().slice(30))unlinkSync(join(directory,old));
  } finally {rmSync(temp,{recursive:true,force:true})}
}
try {backup()}catch{console.error(new Date().toISOString(),'FilmRoom backup failed at',stage);process.exitCode=1}
