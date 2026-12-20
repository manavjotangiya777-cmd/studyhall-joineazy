import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {createRequire} from 'node:module'
const {Pool}=createRequire(new URL('../../backend/package.json',import.meta.url))('pg')
const url=process.env.LIVE_URL
if(!url || !process.env.DATABASE_URL_UNPOOLED)throw Error('Set LIVE_URL and test database connection')
const db=new Pool({connectionString:process.env.DATABASE_URL_UNPOOLED})
const id=randomBytes(8).toString('hex')
const emails=['owner','peer','outside'].map(n=>n+id+'@example.test')
const title='QA '+id
const browser=await chromium.launch({channel:'msedge'})
const button=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const text=async(p,value)=>{
  try{await p.getByText(value,{exact:true}).waitFor()}
  catch(err){console.log((await p.locator('body').innerText()).slice(-420));throw err}
}
const open=async(width=1366)=>{
  const p=await browser.newPage({viewport:{width,height:850}})
  p.on('response',r=>{if(r.url().startsWith(url+'/api/'))console.log(r.status(),r.url().slice(url.length))})
  p.setDefaultTimeout(16000)
  await p.goto(url+'/login')
  return p
}
const login=async(p,role)=>{
  await p.getByLabel('Email address').fill(role==='PROF'?'professor@studyhall.test':'student@studyhall.test')
  await p.getByLabel('Password',{exact:true}).fill(process.env[role+'_PASSWORD'])
  await button(p,'Sign in')
  await text(p,role==='PROF'?'Professor dashboard':'Student dashboard')
}
try{
  const prof=await open()
  await login(prof,'PROF')
  const demo=await open(390)
  await login(demo,'STUDENT')
  await button(demo,'Sign out')
  await demo.waitForURL('**/login')
  console.log('Demo accounts verified')
  const students=[]
  for(const email of emails){
    const p=await open(375)
    await p.getByText('Create student account').click()
    await p.getByLabel('Full name').fill('QA '+email.split(id)[0])
    await p.getByLabel('Email address').fill(email)
    await p.getByLabel('Password',{exact:true}).fill(randomBytes(16).toString('hex'))
    await button(p,'Create account')
    await text(p,'Student dashboard')
    students.push(p)
  }
  const [owner,peer,outside]=students
  await owner.getByLabel('Group name').fill(title)
  await button(owner,'Create group')
  await text(owner,'Group created.')
  const peerId=(await db.query('select id from users where email=$1',[emails[1]])).rows[0].id
  await owner.getByLabel('Student email or ID').fill(peerId)
  await button(owner,'Add member')
  await text(owner,'Member added.')
  await peer.getByLabel('Group name').waitFor()
  await button(peer,'Refresh')
  await text(peer,title)
  console.log('Live registration, group and ID membership verified')
  await button(prof,'Assignments')
  await button(prof,'New assignment')
  await prof.getByLabel('Title').fill(title)
  await prof.getByLabel('Description').fill('Temporary test')
  await prof.getByLabel('Due date and time').fill('2030-05-01T10:00')
  await prof.getByLabel('OneDrive submission link').fill('https://1drv.ms/f/demo')
  await prof.getByLabel('Selected groups').check()
  await prof.getByRole('checkbox',{name:new RegExp(title)}).check()
  await button(prof,'Publish assignment')
  await text(prof,'Assignment published.')
  await button(prof.locator('article').filter({hasText:title}),'Edit')
  await prof.getByLabel('Description').fill('Updated test '+id)
  await button(prof,'Save changes')
  await text(prof,'Assignment updated.')
  await button(outside,'Assignments')
  await outside.getByRole('button',{name:'Refresh assignments'}).waitFor()
  await outside.getByText('Loading assignments…').waitFor({state:'hidden'})
  assert.equal(await outside.getByText('Updated test '+id).count(),0)
  for(const p of [peer,owner]){
    await button(p,'Assignments')
    await text(p,'Updated test '+id)
    const card=p.locator('article').filter({hasText:title})
    await button(card,'Yes, I have submitted')
    await button(p,'Confirm submission')
    await text(card,'Submitted')
    await button(p,'Analytics')
    await text(p,p===peer?'1 of 2 members confirmed':'2 of 2 members confirmed')
  }
  await button(prof,'Analytics')
  const assignment=(await db.query('select id from assignments where title=$1',[title])).rows[0].id
  await prof.getByLabel('Assignment filter').selectOption(assignment)
  await text(prof,'2 of 2 confirmed')
  await prof.getByLabel('Status filter').selectOption('pending')
  await text(prof,'No matching records.')
  await button(prof,'Sign out')
  await prof.waitForURL('**/login')
  console.log('Live targeting, edit, two confirmations, analytics and sign out verified')
}finally{
  await browser.close()
  const c=await db.connect()
  try{
    await c.query('BEGIN')
    const ids=(await c.query('SELECT id FROM users WHERE email=ANY($1)',[emails])).rows.map(r=>r.id)
    const tasks=(await c.query('SELECT id FROM assignments WHERE title=$1',[title])).rows.map(r=>r.id)
    await c.query('DELETE FROM confirmations WHERE assignment_id=ANY($1) AND student_id=ANY($2)',[tasks,ids])
    await c.query('DELETE FROM assignment_groups WHERE assignment_id=ANY($1)',[tasks])
    await c.query('DELETE FROM assignments WHERE id=ANY($1)',[tasks])
    await c.query('DELETE FROM memberships WHERE student_id=ANY($1)',[ids])
    await c.query('DELETE FROM student_groups WHERE name=$1 AND owner_id=ANY($2)',[title,ids])
    await c.query('DELETE FROM users WHERE id=ANY($1)',[ids])
    await c.query('COMMIT')
    console.log('Temporary QA records removed')
  }finally{c.release();await db.end()}
}
