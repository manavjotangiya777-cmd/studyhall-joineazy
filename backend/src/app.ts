import {reports} from './reports.ts'
import {assignments} from './assignments.ts'
import {groups} from './groups.ts'
import express, { type RequestHandler, type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import argon2 from 'argon2'
import { z } from 'zod'
import type { Pool } from 'pg'

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128)
}).strict()
export const registration = credentials.extend({name: z.string().trim().min(2).max(80)})
const fields = 'id, name, email, role'
const lifetime = 3600
const claims = {issuer:'studyhall-api', audience:'studyhall-web'}

export function createApp(db: Pool, secret: string, origin: string, secure = false, demo?: Pool) {
  const demoEmails = new Set(['professor@studyhall.example','student@studyhall.example'])
  if (secret.length < 32) throw new Error('JWT_SECRET must have at least 32 characters')
  const app = express()
  const cookie = {httpOnly:true, secure, sameSite:'lax' as const, path:'/api'}
  const limit = rateLimit({windowMs: 15*60*1000, limit: 20, skipSuccessfulRequests:true,
    message:{error:'Too many attempts. Try again in 15 minutes.'}})
  const dummy = argon2.hash(randomUUID())
  app.use(helmet(), cookieParser())
  app.use((req,res,next)=>{
    res.set('Cache-Control','no-store')
    if(req.method !== 'GET' && req.get('origin') !== origin) {
      res.status(403).json({error:'Invalid request origin.'})
      return
    }
    next()
  }, express.json({limit:'10kb'}))

  const authenticate: RequestHandler = async(req,res,next)=>{
    const reject = () => res.status(401).json({error:'Please sign in again.'})
    let token
    try {
      token = jwt.verify(req.cookies.session,secret,{...claims, algorithms:['HS256']})
    } catch { reject(); return }
    if(typeof token === 'string' || !token.jti || !token.sub) { reject(); return }
    const pool = token.demo === true ? demo : db
    if (!pool) { reject(); return }
    res.locals.pool = pool
    const {rows} = await pool.query(
      'SELECT u.id,u.name,u.email,u.role FROM users u JOIN auth_sessions s ON s.user_id=u.id WHERE s.id=$1 AND u.id=$2 AND s.expires_at>now()',
      [token.jti,token.sub])
    if(!rows.length) { reject(); return }
    res.locals.user = rows[0]
    res.locals.sid = token.jti
    next()
  }
  app.get('/api/health',async(_req,res)=>{
    await db.query('SELECT 1 FROM auth_sessions LIMIT 1')
    res.json({ok:true})
  })
  app.post('/api/auth/register',limit,async(req,res)=>{
    const parsed = registration.safeParse(req.body)
    if(!parsed.success) {res.status(400).json({error:'Enter a valid name, email and password (8–128 characters).'}); return}
    const {name,email,password} = parsed.data
    if (demo && demoEmails.has(email)) {res.status(409).json({error:'Reserved demo email.'});return}
    const {rows} = await db.query(
      "INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'student') ON CONFLICT(email) DO NOTHING RETURNING "+fields,
      [name,email,await argon2.hash(password,{type:argon2.argon2id})])
    if(!rows.length) {res.status(409).json({error:'This email is already registered. Sign in instead.'}); return}
    res.status(201).json({user:rows[0]})
  })
  app.post('/api/auth/login',limit,async(req,res)=>{
    const parsed = credentials.safeParse(req.body)
    if(!parsed.success) {res.status(400).json({error:'Check your email and password.'}); return}
    const {email,password} = parsed.data
    const pool = demo && demoEmails.has(email) ? demo : db
    const {rows} = await pool.query('SELECT '+fields+',password_hash FROM users WHERE email=$1',[email])
    const valid = await argon2.verify(rows[0]?.password_hash ?? await dummy,password)
    if(!valid || !rows.length) {res.status(401).json({error:'Incorrect email or password.'}); return}
    const {password_hash,...user} = rows[0]
    const sid = randomUUID()
    const token = jwt.sign({role:user.role,demo:pool===demo},secret,{...claims,subject:String(user.id),jwtid:sid,expiresIn:lifetime,algorithm:'HS256'})
    await pool.query('DELETE FROM auth_sessions WHERE expires_at<=now()')
    await pool.query("INSERT INTO auth_sessions VALUES ($1,$2,now()+$3*interval '1 second')",[sid,user.id,lifetime])
    res.cookie('session',token,{...cookie,maxAge:lifetime*1000}).json({user})
  })
  app.get('/api/auth/me',authenticate,(_req,res)=>res.json({user:res.locals.user}))
  app.post('/api/auth/logout',authenticate,async(_req,res)=>{
    await res.locals.pool.query('DELETE FROM auth_sessions WHERE id=$1',[res.locals.sid])
    res.clearCookie('session',cookie).sendStatus(204)
  })
  for (const [path, factory] of Object.entries({groups, assignments, reports})) {
    const primary = factory(db)
    const review = demo && factory(demo)
    app.use('/api/'+path,authenticate,(req,res,next)=>{
      const router = review && res.locals.pool === demo ? review : primary
      router(req,res,next)
    })
  }
  for(const role of ['admin','student']) {
    app.get('/api/'+(role==='admin'?'professor':'student')+'/dashboard',authenticate,(_req,res)=>{
      if(res.locals.user.role!==role){res.status(403).json({error:'Access denied.'});return}
      res.json({user:res.locals.user})
    })
  }
  const errors: ErrorRequestHandler = (err,_req,res,_next)=>{
    const status = [400,413].includes(err.status) ? err.status : 500
    if(status===500) console.error('Request failed',err.code ?? err.name)
    res.status(status).json({error:status===500?'Service unavailable. Please retry.':'Invalid request.'})
  }
  app.use(errors)
  return app
}
