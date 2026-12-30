// Prisma renvoie un Date pour une colonne @db.Date : le contrat veut "AAAA-MM-JJ"
export const toDateOnly = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null)

// Date du jour en UTC (limite connue documentee dans le contrat)
export const todayUtc = () => new Date().toISOString().slice(0, 10)

// Ajoute des jours a une date "AAAA-MM-JJ" (calcul en UTC, sans probleme d'heure d'ete)
export const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10)
