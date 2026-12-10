import express from 'express'
import {prisma} from './lib/prisma'

export function createApp(){
    const app = express()

    app.use(express.json())

    app.get('/api/health', async (_req, res) => {
       try {
        await prisma.$queryRaw`SELECT 1`
        res.json({status: 'ok', database:'up'})
       }catch {
        res.status(503).json({ status: 'error', database: 'down'})
       }
    })

    return app
}