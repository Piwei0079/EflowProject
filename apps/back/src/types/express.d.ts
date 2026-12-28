declare global {
  namespace Express {
    interface Request {
      userId?: string
      projectId?: string
      projectRole?: 'ADMIN' | 'MEMBER'
    }
  }
}

export {}
