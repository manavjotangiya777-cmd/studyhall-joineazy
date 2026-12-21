import {build} from '../frontend/node_modules/esbuild/lib/main.js'
import {mkdir,copyFile,readFile,writeFile,readdir,unlink} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const dir='.local/release'
await mkdir(dir+'/api',{recursive:true})
await mkdir(dir+'/public/assets',{recursive:true})
const html=await readFile('../frontend/dist/index.html','utf8')
for(const file of await readdir(dir+'/public/assets')){
  if(/^index-[\w-]+\.(js|css)$/.test(file)&&!html.includes('assets/'+file))await unlink(dir+'/public/assets/'+file)
}
for(const [asset] of html.matchAll(/assets\/[\w.-]+\.(?:css|js)/g)){
  await copyFile('../frontend/dist/'+asset,dir+'/public/'+asset)
}
await copyFile('../frontend/dist/index.html',dir+'/public/index.html')
const pkg=JSON.parse(await readFile('package.json','utf8'))
pkg.scripts={}
pkg.engines={node:'24.x'}
await writeFile(dir+'/package.json',JSON.stringify(pkg,null,2))
await copyFile('package-lock.json',dir+'/package-lock.json')
await copyFile('vercel.json',dir+'/vercel.json')
await writeFile(dir+'/.vercelignore','.env*\nnode_modules/\n')
await build({entryPoints:['src/vercel.ts'],outfile:dir+'/api/index.mjs',bundle:true,platform:'node',target:'node24',packages:'external',format:'esm'})
