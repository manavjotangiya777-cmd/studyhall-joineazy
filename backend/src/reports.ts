import {Router} from 'express'
import type {Pool} from 'pg'
import {eligibility} from './assignments.ts'

type Entry={
  studentId:string; studentName:string; groupId:string|null; groupName:string|null
  assignmentId:string; title:string; dueAt:Date; confirmedAt:Date|null; overdue:boolean; late:boolean
}
function summary(rows:Entry[]){
  const confirmed=rows.filter(r=>r.confirmedAt).length
  return {total:rows.length,confirmed,pending:rows.length-confirmed,
    late:rows.filter(r=>r.late).length,overdue:rows.filter(r=>r.overdue).length}
}
export function reports(db:Pool){
  const router=Router()
  router.get('/me',async(_req,res)=>{
    const {user}=res.locals
    if(user.role!=='student'){res.status(403).json({error:'Student access required.'});return}
    // Return only personal timestamps and group counts, never classmates' records.
    const {rows}=await db.query(`
      SELECT a.id,a.title,a.due_at AS "dueAt",my.confirmed_at AS "confirmedAt",
        COALESCE(my.confirmed_at>a.due_at,false) AS late,
        my.confirmed_at IS NULL AND a.due_at<now() AS overdue,
        count(m.student_id)::int AS members,count(c.student_id)::int AS submitted
      FROM assignments a
      LEFT JOIN confirmations my ON my.assignment_id=a.id AND my.student_id=$1
      LEFT JOIN memberships mine ON mine.student_id=$1
      LEFT JOIN memberships m ON m.group_id=mine.group_id
      LEFT JOIN confirmations c ON c.student_id=m.student_id AND c.assignment_id=a.id
      WHERE ${eligibility('$1')}
      GROUP BY a.id,my.confirmed_at ORDER BY a.due_at,a.id`,[user.id])
    const group=await db.query('SELECT g.id,g.name FROM student_groups g JOIN memberships m ON g.id=m.group_id WHERE m.student_id=$1',[user.id])
    res.json({summary:summary(rows),assignments:rows,group:group.rowCount?{
      ...group.rows[0],total:rows.length,completed:rows.filter(r=>r.members>0&&r.members===r.submitted).length
    }:null})
  })
  router.get('/',async(req,res)=>{
    if(res.locals.user.role!=='admin'){res.status(403).json({error:'Professor access required.'});return}
    const id=req.query.assignmentId
    if(id!==undefined&&(typeof id!=='string'||! /^[1-9]\d{0,18}$/.test(id)||BigInt(id)>9223372036854775807n)){
      res.status(400).json({error:'Invalid assignment ID.'});return
    }
    const assignments=await db.query('SELECT id,title FROM assignments ORDER BY due_at,id')
    if(id&&!assignments.rows.some(a=>a.id===id)){res.status(404).json({error:'Assignment not found.'});return}
    // Start from eligible student/assignment pairs so missing submissions remain visible.
    const {rows}=await db.query<Entry>(`
      SELECT s.id AS "studentId",s.name AS "studentName",g.id AS "groupId",g.name AS "groupName",
        a.id AS "assignmentId",a.title,a.due_at AS "dueAt",c.confirmed_at AS "confirmedAt",
        COALESCE(c.confirmed_at>a.due_at,false) AS late,
        c.confirmed_at IS NULL AND a.due_at<now() AS overdue
      FROM users s JOIN assignments a ON ${eligibility('s.id')}
      LEFT JOIN memberships m ON m.student_id=s.id
      LEFT JOIN student_groups g ON g.id=m.group_id
      LEFT JOIN confirmations c ON c.student_id=s.id AND c.assignment_id=a.id
      WHERE s.role='student' AND ($1::bigint IS NULL OR a.id=$1)
      ORDER BY g.name,g.id,s.name,s.id,a.due_at,a.id`,[id??null])
    const byGroup=new Map<string|null,Entry[]>()
    for(const row of rows){
      if(!byGroup.has(row.groupId))byGroup.set(row.groupId,[])
      byGroup.get(row.groupId)!.push(row)
    }
    const groups=Array.from(byGroup,([id,entries])=>{
      const work=new Set(entries.map(r=>r.assignmentId))
      const incomplete=new Set(entries.filter(r=>!r.confirmedAt).map(r=>r.assignmentId))
      return {id,name:entries[0].groupName??'Ungrouped',...summary(entries),
        members:new Set(entries.map(r=>r.studentId)).size,work:work.size,completed:work.size-incomplete.size}
    })
    res.json({assignments:assignments.rows,summary:summary(rows),groups,entries:rows})
  })
  return router
}
