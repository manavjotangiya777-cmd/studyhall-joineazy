import {connect} from './db.ts'
import {registration} from './app.ts'
import argon2 from 'argon2'

const input = registration.safeParse({name:process.env.PROF_NAME,email:process.env.PROF_EMAIL,password:process.env.PROF_PASSWORD})
if(!input.success) throw new Error('Set PROF_NAME, PROF_EMAIL and PROF_PASSWORD (8–128 characters)')
const {name,email,password} = input.data
const db = connect()
try {
  const result = await db.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'admin') ON CONFLICT(email) DO NOTHING",[name,email,await argon2.hash(password)])
  if(!result.rowCount) {
    const existing=(await db.query('SELECT role,password_hash FROM users WHERE email=$1',[email])).rows[0]
    if(!process.argv.includes('--ensure') || existing?.role!=='admin' || !await argon2.verify(existing.password_hash,password))
      throw new Error('Email already registered. Existing account unchanged.')
    console.log('Professor already configured')
  } else console.log('Professor created')
} finally { await db.end() }
