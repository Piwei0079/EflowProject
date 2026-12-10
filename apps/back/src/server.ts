import 'dotenv/config'
import { createApp } from './app'

const PORT = Number(process.env.PORT ?? 3000)

createApp().listen(PORT, () => {
  console.log(`API prete sur http://localhost:${PORT}`)
})
