import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import {Pool} from 'pg'
import {createApp} from '../src/app.ts'
import {migrate} from '../src/db.ts'

export async function fixture(t,origin='http://localhost:5173'){
  const name='phase1_'+randomBytes(10).toString('hex')
  const config={host:'127.0.0.1',user:'dashboard',password:process.env.POSTGRES_PASSWORD,port:5432}
  const admin=new Pool({...config,database:'postgres'})
  await admin.query('CREATE DATABASE '+name)
  const db=new Pool({...config,database:name})
  let server
  t.after(async()=>{
    server?.close()
    await db.end()
    try {await admin.query('DROP DATABASE '+name)} finally {await admin.end()}
  })
  await db.query(readFileSync(new URL('../db/001_init.sql',import.meta.url),'utf8'))
  await migrate(db)
  const secret=randomBytes(32).toString('hex')
  server=createApp(db,secret,origin).listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  return {db,url,secret,origin}
}
