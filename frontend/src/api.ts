export type User={id:string;name:string;email:string;role:'student'|'admin'}
export const routeFor=(user:User)=>user.role==='admin'?'/professor':'/student'
export class ApiError extends Error {
  status:number
  constructor(status:number,message:string){super(message);this.status=status}
}
export async function request<T>(path:string,data?:object,method='POST'):Promise<T>{
  const response=await fetch('/api'+path,data?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  if(response.status===204)return null as T
  const body=await response.json().catch(()=>null)
  if(!response.ok || !body)throw new ApiError(response.status,body?.error??'Cannot reach the portal. Please try again.')
  return body
}
export async function api(path:string,data?:Record<string,string>):Promise<User|null>{
  const result=await request<{user:User}|null>(path,data)
  return result?.user??null
}
