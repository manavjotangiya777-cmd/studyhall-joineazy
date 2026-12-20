import {Pool} from 'pg'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import argon2 from 'argon2'
const connectionString=process.env.DATABASE_URL_UNPOOLED
if(!connectionString || !new URL(connectionString).hostname.endsWith('.neon.tech'))throw Error('Use the new Neon database')
const pool=new Pool({connectionString,connectionTimeoutMillis:20000})
const client=await pool.connect()
try{
  if((await client.query("select 1 from pg_tables where schemaname='public'")).rowCount)throw Error('Requires empty database')
  const path='.env.cloud-demo'
  if(!existsSync(path))writeFileSync(path,['PROF','STUDENT'].map(key=>key+'_PASSWORD='+randomBytes(18).toString('base64url')).join('\n')+'\n',{flag:'wx'})
  process.loadEnvFile(path)
  await client.query('BEGIN')
  await client.query(readFileSync('db/001_init.sql','utf8').replace(/^BEGIN;/,'').replace(/COMMIT;\s*$/,''))
  await client.query(readFileSync('db/002_sessions.sql','utf8'))
  for(const [name,email,role,key] of [['Professor Demo','professor@studyhall.test','admin','PROF_PASSWORD'],['Student Demo','student@studyhall.test','student','STUDENT_PASSWORD']]){
    await client.query('INSERT INTO users(name,email,role,password_hash) VALUES($1,$2,$3,$4)',[name,email,role,await argon2.hash(process.env[key])])
  }
  await client.query('COMMIT')
  console.log('Created empty schema and two demo accounts')
}catch(e){await client.query('ROLLBACK');throw e}
finally{client.release();await pool.end()}
