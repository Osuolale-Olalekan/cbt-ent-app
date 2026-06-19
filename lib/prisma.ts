import { PrismaClient } from '@prisma/client'

const orgScoped = ['Exam', 'User', 'Result', 'Question', 'ExamSession', 'Notification']

function makePrisma() {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    datasources: {
      db: {
        url: process.env.DATABASE_URL,
      },
    },
  }).$extends({
    query: {
      $allModels: {
        async findMany({ model, args, query }) {
          if (orgScoped.includes(model)) {
            const where = (args as any)?.where ?? {}
            if (!where.organizationId && !where.userId && !where.sessionId) {
              if (process.env.NODE_ENV === 'development') {
                console.warn(
                  `[Prisma] Missing organizationId in ${model}.findMany — add org scope for multi-tenancy safety`
                )
              }
            }
          }
          return query(args)
        },
      },
    },
  })
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof makePrisma> | undefined
}

export const prisma = globalForPrisma.prisma ?? makePrisma()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export default prisma