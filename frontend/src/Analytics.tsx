import {useEffect,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {RefreshCw,CheckCircle2,Clock3,CalendarClock,Search} from 'lucide-react'
import {ApiError,request,type User} from './api'

type Counts={total:number;confirmed:number;pending:number;late:number;overdue:number}
type RecordStatus={title:string;dueAt:string;confirmedAt:string|null;late:boolean;overdue:boolean}
type Entry=RecordStatus & {studentId:string;studentName:string;groupId:string|null;groupName:string|null;assignmentId:string}
type Team=Counts & {id:string|null;name:string;members:number;work:number;completed:number}
type AdminReport={summary:Counts;groups:Team[];entries:Entry[];assignments:{id:string;title:string}[]}
type MyReport={summary:Counts;group:{name:string;completed:number;total:number}|null;assignments:(RecordStatus & {id:string;submitted:number;members:number})[]}
const panel='min-w-0 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm'
const title='text-lg font-bold tracking-tight'
const control='max-w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm'
const percent=(n:number,d:number)=>d?Math.round(n*100/d):0
const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})
function Bar({done,total,label}:{done:number;total:number;label:string}){
  return <progress aria-label={label} className="block h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-slate-100 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-indigo-600 accent-indigo-600" max={total||1} value={done}/>
}
function Status({row}:{row:RecordStatus}){
  const state=row.late?'Submitted late':row.confirmedAt?'Submitted':row.overdue?'Overdue':'Pending'
  return <div>
    <span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold '+(row.late?'bg-amber-100 text-amber-900':row.confirmedAt?'bg-emerald-100 text-emerald-900':row.overdue?'bg-rose-100 text-rose-800':'bg-slate-100 text-slate-700')}>{state}</span>
    <p className="mt-1 text-xs text-slate-500">{row.confirmedAt?'Confirmed':'Due'} {date.format(new Date(row.confirmedAt??row.dueAt))}</p>
  </div>
}
function Overview({stats,admin}:{stats:Counts;admin:boolean}){
  const rate=percent(stats.confirmed,stats.total)
  return <section aria-label="Completion overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-3xl bg-[#5243c5] p-4 text-white sm:p-5">
      <div><p className="text-sm font-medium">{admin?'Completion':'My progress'}</p>
        <strong className="text-3xl">{stats.total?rate+'%':'—'}</strong>
        <p className="text-xs text-indigo-100">{stats.confirmed} of {stats.total} {admin?'confirmations':'assignments'}</p></div>
      <div aria-hidden className="grid size-14 place-items-center rounded-full" style={{background:'conic-gradient(#ffdda5 '+rate+'%,#ffffff30 0)'}}><div className="size-10 rounded-full bg-[#5243c5]"/></div>
    </div>
    {[{label:'Submitted',count:stats.confirmed,detail:stats.late+' late',Icon:CheckCircle2,color:'text-emerald-700'},
      {label:'Pending',count:stats.pending,detail:'Includes overdue',Icon:Clock3,color:'text-indigo-600'},
      {label:'Overdue',count:stats.overdue,detail:'Past due and pending',Icon:CalendarClock,color:'text-rose-600'}].map(({label,count,detail,Icon,color})=>
      <div key={label} className={panel}><div className="flex items-center justify-between gap-1 text-sm text-slate-600">{label}<Icon size={18} className={color}/></div>
        <strong className="text-3xl">{count}</strong><p className="text-xs text-slate-500">{detail}</p></div>)}
  </section>
}
function StudentProgress({report}:{report:MyReport}){
  const {group,assignments}=report
  return <section className={panel}>
    <h2 className={title}>Group progress</h2>
    {group?<div className="my-4 rounded-2xl bg-indigo-50 p-4">
      <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm font-semibold text-indigo-900"><span className="wrap-anywhere">{group.name}</span><span>{group.completed} of {group.total} assignments complete</span></div>
      <Bar label="Group assignments complete" done={group.completed} total={group.total}/>
      <p className="mt-2 text-sm text-indigo-800">An assignment is complete when every current member confirms.</p>
    </div>:<p className="my-4 text-slate-600">Join a group to track team progress. Your individual work is shown below.</p>}
    {!assignments.length&&<p>No assignments yet.</p>}
    {assignments.map(row=><div key={row.id} className="grid items-center gap-3 border-t border-slate-100 py-4 sm:grid-cols-3">
      <strong className="wrap-anywhere">{row.title}</strong><Status row={row}/>
      {group&&<div><p className="mb-2 text-sm">{row.submitted} of {row.members} members confirmed</p><Bar label={row.title+' member confirmations'} done={row.submitted} total={row.members}/></div>}
    </div>)}
  </section>
}
function ProfessorReport({report}:{report:AdminReport}){
  const [team,setTeam]=useState('')
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('')
  const entries=report.entries.filter(r=>(!team||(r.groupId??'none')===team)&&
    (r.studentName+' #'+r.studentId).toLowerCase().includes(query.toLowerCase().trim())&&
    (!filter||(filter==='submitted'?!!r.confirmedAt:filter==='pending'?!r.confirmedAt:filter==='late'?r.late:r.overdue)))
  return <>
    <section className={panel}>
      <h2 className={title}>Group performance</h2>
      <p className="mt-1 text-sm text-slate-500">Each student counts once per assigned task. Select a group to filter the student report.</p>
      {!report.groups.length&&<p className="mt-5">No eligible students for this selection.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {report.groups.map(g=>{
          const key=g.id??'none'
          return <button key={key} aria-pressed={team===key} onClick={()=>setTeam(team===key?'':key)}
            className={'min-w-0 rounded-2xl border p-4 text-left hover:border-indigo-400 '+(team===key?'border-indigo-500 bg-indigo-50':'border-slate-200')}>
            <div className="flex justify-between gap-2"><strong className="wrap-anywhere">{g.name}{g.id?' #'+g.id:''}</strong><strong className="text-indigo-700">{percent(g.confirmed,g.total)}%</strong></div>
            <p className="my-2 text-sm">{g.confirmed} of {g.total} confirmed</p>
            <Bar label={g.name+' confirmations'} done={g.confirmed} total={g.total}/>
            <p className="mt-2 text-xs text-slate-600">{g.members} {g.members===1?'student':'students'}{g.id?' · '+g.completed+' of '+g.work+' assignments fully complete':''}</p>
          </button>
        })}
      </div>
    </section>
    <section className={panel}>
      <h2 className={title}>Student report</h2>
      <div className="my-4 flex flex-wrap gap-3">
        <label className={control+' flex items-center gap-2'}><Search size={16}/><input aria-label="Find student" className="min-w-0" placeholder="Student name or ID" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <select className={control} aria-label="Group filter" value={team} onChange={e=>setTeam(e.target.value)}>
          <option value="">All groups</option>{report.groups.map(g=><option key={g.id??'none'} value={g.id??'none'}>{g.name}{g.id?' #'+g.id:''}</option>)}
        </select>
        <select className={control} aria-label="Status filter" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="">All statuses</option><option value="submitted">Submitted</option><option value="pending">Pending</option><option value="late">Late</option><option value="overdue">Overdue</option>
        </select>
      </div>
      {!entries.length&&<p>No matching records.</p>}
      {entries.map(row=><div key={row.studentId+'-'+row.assignmentId} className="grid items-center gap-2 border-t border-slate-100 py-4 text-sm sm:grid-cols-3">
        <div className="wrap-anywhere"><strong>{row.studentName} #{row.studentId}</strong><p className="text-slate-500">{row.groupName??'Ungrouped'}</p></div>
        <span className="wrap-anywhere">{row.title} #{row.assignmentId}</span><Status row={row}/>
      </div>)}
    </section>
  </>
}
export default function Analytics({user}:{user:User}){
  const admin=user.role==='admin'
  const navigate=useNavigate()
  const [id,setId]=useState('')
  const [version,setVersion]=useState(0)
  const [data,setData]=useState<AdminReport|MyReport>()
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let active=true
    setFailed(false);setData(undefined)
    request<AdminReport|MyReport>(admin?'/reports'+(id?'?assignmentId='+id:''):'/reports/me')
      .then(result=>{if(active)setData(result)})
      .catch(e=>{
        if(!active)return
        if(e instanceof ApiError&&e.status===401)navigate('/login',{replace:true})
        else setFailed(true)
      })
    return ()=>{active=false}
  },[admin,id,version,navigate])
  return <div className="grid min-w-0 grid-cols-1 gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className={title}>{admin?'Submission analytics':'My progress'}</h2>
      {data&&'groups' in data&&<select aria-label="Assignment filter" className={control} value={id} onChange={e=>setId(e.target.value)}>
        <option value="">All assignments</option>{data.assignments.map(a=><option key={a.id} value={a.id}>{a.title} #{a.id}</option>)}
      </select>}
      <button className="flex items-center gap-2 text-sm font-semibold text-indigo-700" onClick={()=>setVersion(v=>v+1)}><RefreshCw size={15}/>Refresh report</button>
    </div>
    {failed?<p role="alert">Could not load the report. Try refreshing.</p>:!data?<p role="status">Loading report…</p>:<>
      <Overview stats={data.summary} admin={admin}/>
      {'groups' in data?<ProfessorReport report={data}/>:<StudentProgress report={data}/>}
    </>}
  </div>
}
