// Prisma renvoie un Date pour une colonne @db.Date : le contrat veut "AAAA-MM-JJ"
export const toDateOnly = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null)

// Date du jour en UTC (limite connue documentee dans le contrat)
export const todayUtc = () => new Date().toISOString().slice(0, 10)
