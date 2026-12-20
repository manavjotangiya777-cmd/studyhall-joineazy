import {createApp} from './app.ts'
import {connect} from './db.ts'

if(!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL')
const origin=process.env.APP_ORIGIN || 'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL
const app=createApp(connect(),process.env.JWT_SECRET??'',origin,true)
export default app
