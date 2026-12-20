import { connect, migrate } from './db.ts'
import { createApp } from './app.ts'

const db = connect()
await migrate(db)
const production = process.env.NODE_ENV === 'production'
if(production && !process.env.APP_ORIGIN) throw new Error('Set APP_ORIGIN')
const app = createApp(db,process.env.JWT_SECRET ?? '',process.env.APP_ORIGIN ?? 'http://localhost:5173',production)
const port = Number(process.env.PORT ?? 4000)
app.listen(port,process.env.API_HOST ?? (production?'0.0.0.0':'127.0.0.1'),()=>console.log('API listening on '+port))
