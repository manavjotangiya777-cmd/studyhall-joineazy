import {createApp} from './app.ts'
import {connect} from './db.ts'

if(!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL')
const origin=process.env.APP_ORIGIN || 'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL
import {Pool} from 'pg'
const direct = process.env.DATABASE_URL_UNPOOLED
// No public fallback if the demo schema is missing.
const demo = direct ? new Pool({connectionString:direct,options:'-c search_path=review_demo',max:3}) : undefined
const app=createApp(connect(),process.env.JWT_SECRET??'',origin,true,demo)
export default app
