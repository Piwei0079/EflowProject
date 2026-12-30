import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { prisma } from '../src/lib/prisma'

// Jeu de donnees reproductible : comptes de demonstration (soutenance, E2E)
// + un compte avec 500 taches pour les tests de performance.
// Ce mot de passe n'est PAS un secret : il est documente dans le README (comptes de demo).
const DEMO_PASSWORD = 'Demo-TaskFlow-2027!'
const PERF_TASKS = 500

const STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const
const PRIORITIES = ['LOW', 'NORMAL', 'HIGH'] as const

// Echeances relatives a aujourd'hui : les retards et echeances proches existent a chaque execution
const day = (offset: number) =>
  new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10))

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed refuse en production : il efface toutes les donnees')
  }

  await prisma.$executeRawUnsafe(
    'TRUNCATE "RefreshToken","Task","ProjectMember","Project","User" CASCADE',
  )

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12)
  const createUser = (name: string, username: string) =>
    prisma.user.create({
      data: { name, username, email: `${username}@example.com`, passwordHash },
    })

  const alice = await createUser('Alice Martin', 'alice')
  const bob = await createUser('Bob Durand', 'bob')
  const chloe = await createUser('Chloe Petit', 'chloe')
  const perf = await createUser('Compte Perf', 'perf')

  const site = await prisma.project.create({
    data: {
      name: 'Site vitrine',
      description: "Refonte du site de l'agence",
      endDate: day(45),
      members: {
        create: [
          { userId: alice.id, role: 'ADMIN' },
          { userId: bob.id, role: 'MEMBER' },
        ],
      },
    },
  })
  const tools = await prisma.project.create({
    data: { name: 'Outils internes', members: { create: { userId: alice.id, role: 'ADMIN' } } },
  })
  const chloeProject = await prisma.project.create({
    data: { name: 'Projet de Chloe', members: { create: { userId: chloe.id, role: 'ADMIN' } } },
  })
  const perfProject = await prisma.project.create({
    data: { name: 'Projet perf', members: { create: { userId: perf.id, role: 'ADMIN' } } },
  })

  type Row = [
    string,
    (typeof STATUSES)[number],
    (typeof PRIORITIES)[number],
    number | null,
    string | null,
  ]
  const demoTasks = (projectId: string, creatorId: string, rows: Row[]) =>
    rows.map(([title, status, priority, dueOffset, assigneeId]) => ({
      projectId,
      creatorId,
      title,
      status,
      priority,
      dueDate: dueOffset === null ? null : day(dueOffset),
      assigneeId,
    }))

  await prisma.task.createMany({
    data: [
      ...demoTasks(site.id, alice.id, [
        ['Maquette page accueil', 'TODO', 'HIGH', -3, bob.id],
        ['Maquette page contact', 'IN_PROGRESS', 'NORMAL', 2, bob.id],
        ['Integrer le formulaire', 'TODO', 'NORMAL', 5, alice.id],
        ["Choisir l'hebergeur", 'DONE', 'LOW', -10, alice.id],
        ['Rediger les mentions legales', 'TODO', 'LOW', null, null],
        ['Optimiser les images', 'IN_PROGRESS', 'HIGH', -1, alice.id],
        ['Tester sur mobile', 'TODO', 'NORMAL', 12, bob.id],
        ['Mettre en ligne', 'TODO', 'HIGH', 40, null],
      ]),
      ...demoTasks(tools.id, alice.id, [
        ['Mettre a jour les dependances', 'TODO', 'NORMAL', 7, alice.id],
        ['Sauvegarde automatique', 'DONE', 'HIGH', -2, alice.id],
      ]),
      ...demoTasks(chloeProject.id, chloe.id, [
        ['Tache privee de Chloe', 'TODO', 'HIGH', -1, chloe.id],
      ]),
      // Volume pour k6 : repartition fixe des statuts, priorites, echeances et responsables
      ...Array.from({ length: PERF_TASKS }, (_, i) => ({
        projectId: perfProject.id,
        creatorId: perf.id,
        title: i % 10 === 0 ? `Maquette perf ${i}` : `Tache perf ${i}`,
        status: STATUSES[i % 3],
        priority: PRIORITIES[Math.floor(i / 3) % 3],
        dueDate: i % 5 === 0 ? null : day((i % 60) - 20),
        assigneeId: i % 2 === 0 ? perf.id : null,
      })),
    ],
  })

  console.log(`Seed termine : 4 comptes, 4 projets, ${11 + PERF_TASKS} taches`)
  console.log(`Comptes : alice, bob, chloe, perf (@example.com) / mot de passe ${DEMO_PASSWORD}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
