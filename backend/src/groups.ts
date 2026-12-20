import { Router } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'

const id = z.string().refine(value => /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n)
const groupInput = z.object({name:z.string().trim().min(2).max(80)}).strict()
const memberInput = z.union([
  z.object({email:z.string().trim().toLowerCase().email().max(254)}).strict(),
  z.object({studentId:id}).strict()
])

async function roster(db: Pool, studentId: string) {
  const {rows} = await db.query(`
    SELECT g.id, g.name, g.owner_id AS "ownerId",
      json_agg(json_build_object('id',u.id::text,'name',u.name,'email',u.email,
        'joinedAt',m.joined_at) ORDER BY (u.id=g.owner_id) DESC, m.joined_at, u.id) AS members
    FROM memberships mine JOIN student_groups g ON g.id=mine.group_id
    JOIN memberships m ON m.group_id=g.id JOIN users u ON u.id=m.student_id
    WHERE mine.student_id=$1 GROUP BY g.id`,[studentId])
  return rows[0] ?? null
}

export function groups(db:Pool) {
  const router=Router()
  router.get('/',async(_req,res)=>{
    if(res.locals.user.role!=='admin'){res.status(403).json({error:'Professor access required.'});return}
    const {rows}=await db.query(`SELECT g.id,g.name,count(m.student_id)::int AS "memberCount"
      FROM student_groups g JOIN memberships m ON m.group_id=g.id GROUP BY g.id ORDER BY g.name,g.id`)
    res.json({groups:rows})
  })
  router.use((_req,res,next)=>{
    if(res.locals.user.role!=='student'){res.status(403).json({error:'Student access required.'});return}
    next()
  })
  router.get('/me',async(_req,res)=>{
    res.json({group:await roster(db,res.locals.user.id)})
  })
  router.post('/',async(req,res)=>{
    const input=groupInput.safeParse(req.body)
    if(!input.success){res.status(400).json({error:'Enter a group name with 2–80 characters.'});return}
    const owner=res.locals.user.id
    const client=await db.connect()
    try{
      await client.query('BEGIN')
      const {rows}=await client.query('INSERT INTO student_groups(name,owner_id) VALUES($1,$2) RETURNING id',[input.data.name,owner])
      await client.query('INSERT INTO memberships(student_id,group_id) VALUES($1,$2)',[owner,rows[0].id])
      await client.query('COMMIT')
    }catch(error){
      await client.query('ROLLBACK')
      if((error as {code?:string}).code==='23505'){
        res.status(409).json({error:'You already belong to a group. Refresh to see it.'});return
      }
      throw error
    }finally{client.release()}
    res.status(201).json({group:await roster(db,owner)})
  })
  router.post('/:id/members',async(req,res)=>{
    const groupId=req.params.id
    const input=memberInput.safeParse(req.body)
    if(!id.safeParse(groupId).success || !input.success){
      res.status(400).json({error:'Check the group ID and enter one student email or numeric ID.'});return
    }
    const owner=res.locals.user.id
    const owned=await db.query('SELECT 1 FROM student_groups WHERE id=$1 AND owner_id=$2',[groupId,owner])
    if(!owned.rowCount){res.status(403).json({error:'Only the group owner can add members.'});return}
    const byEmail='email' in input.data
    const student=await db.query("SELECT id FROM users WHERE role='student' AND "+
      (byEmail?'email=$1':'id=$1'),['email' in input.data?input.data.email:input.data.studentId])
    if(!student.rowCount){res.status(404).json({error:'No registered student found with that email or ID.'});return}
    const added=await db.query('INSERT INTO memberships(student_id,group_id) VALUES($1,$2) ON CONFLICT(student_id) DO NOTHING',
      [student.rows[0].id,groupId])
    if(!added.rowCount){res.status(409).json({error:'This student already belongs to a group.'});return}
    res.status(201).json({group:await roster(db,owner)})
  })
  return router
}
