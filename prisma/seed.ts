import { PrismaClient, LeadStatus, LeadSource } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  // ── Usuário demo ────────────────────────────────────────────────
  const password = await bcrypt.hash('123456', 10);
  const user = await prisma.user.upsert({
    where: { email: 'demo@si.com' },
    update: {},
    create: {
      name: 'Corretor Demo',
      email: 'demo@si.com',
      password,
      role: 'ADMIN',
    },
  });
  console.log(`✓ Usuário demo: ${user.email} / senha: 123456`);

  // Reset de dados de demonstração (idempotente)
  await prisma.lead.deleteMany({ where: { ownerId: user.id } });
  await prisma.property.deleteMany({});

  // ── Imóveis ─────────────────────────────────────────────────────
  const properties = await Promise.all(
    [
      {
        title: 'Apartamento 3 quartos no Batel',
        type: 'APARTMENT' as const,
        purpose: 'SALE' as const,
        price: 890000,
        bedrooms: 3,
        bathrooms: 2,
        area: 110,
        city: 'Curitiba',
        neighborhood: 'Batel',
        description: 'Apartamento alto padrão com varanda gourmet e 2 vagas.',
      },
      {
        title: 'Casa em condomínio - Santa Felicidade',
        type: 'HOUSE' as const,
        purpose: 'SALE' as const,
        price: 1250000,
        bedrooms: 4,
        bathrooms: 3,
        area: 240,
        city: 'Curitiba',
        neighborhood: 'Santa Felicidade',
        description: 'Casa com piscina e churrasqueira em condomínio fechado.',
      },
      {
        title: 'Studio mobiliado no Centro',
        type: 'APARTMENT' as const,
        purpose: 'RENT' as const,
        price: 2200,
        bedrooms: 1,
        bathrooms: 1,
        area: 38,
        city: 'Curitiba',
        neighborhood: 'Centro',
        description: 'Studio mobiliado, ideal para investimento ou moradia.',
      },
      {
        title: 'Sala comercial - Água Verde',
        type: 'COMMERCIAL' as const,
        purpose: 'RENT' as const,
        price: 3500,
        area: 65,
        city: 'Curitiba',
        neighborhood: 'Água Verde',
        description: 'Sala comercial com recepção e 2 banheiros.',
      },
      {
        title: 'Terreno 450m² - São José dos Pinhais',
        type: 'LAND' as const,
        purpose: 'SALE' as const,
        price: 380000,
        area: 450,
        city: 'São José dos Pinhais',
        neighborhood: 'Centro',
        description: 'Terreno plano em região de expansão.',
      },
    ].map((data) => prisma.property.create({ data })),
  );
  console.log(`✓ ${properties.length} imóveis criados`);

  // ── Leads distribuídos no funil ─────────────────────────────────
  const leadsSeed: Array<{
    name: string;
    email: string;
    phone: string;
    status: LeadStatus;
    source: LeadSource;
    budget?: number;
    notes?: string;
    propertyIdx?: number;
  }> = [
    { name: 'Ana Paula Souza', email: 'ana@email.com', phone: '41 99999-0001', status: 'NEW', source: 'WEBSITE', budget: 900000, propertyIdx: 0, notes: 'Veio pelo site, interesse no Batel.' },
    { name: 'Bruno Carvalho', email: 'bruno@email.com', phone: '41 99999-0002', status: 'NEW', source: 'PORTAL', budget: 400000, propertyIdx: 4 },
    { name: 'Carla Mendes', email: 'carla@email.com', phone: '41 99999-0003', status: 'CONTACTED', source: 'WHATSAPP', budget: 1200000, propertyIdx: 1, notes: 'Retornar ligação na quinta.' },
    { name: 'Diego Lima', email: 'diego@email.com', phone: '41 99999-0004', status: 'CONTACTED', source: 'REFERRAL', budget: 2500 },
    { name: 'Eduarda Rocha', email: 'edu@email.com', phone: '41 99999-0005', status: 'QUALIFIED', source: 'WEBSITE', budget: 890000, propertyIdx: 0, notes: 'Pré-aprovação bancária ok.' },
    { name: 'Felipe Antunes', email: 'felipe@email.com', phone: '41 99999-0006', status: 'QUALIFIED', source: 'SOCIAL', budget: 3500, propertyIdx: 3 },
    { name: 'Gabriela Nunes', email: 'gabi@email.com', phone: '41 99999-0007', status: 'NEGOTIATION', source: 'PORTAL', budget: 1250000, propertyIdx: 1, notes: 'Proposta enviada, aguardando.' },
    { name: 'Henrique Dias', email: 'henrique@email.com', phone: '41 99999-0008', status: 'WON', source: 'REFERRAL', budget: 2200, propertyIdx: 2, notes: 'Contrato assinado!' },
    { name: 'Isabela Freitas', email: 'isa@email.com', phone: '41 99999-0009', status: 'LOST', source: 'WEBSITE', budget: 380000, notes: 'Comprou com a concorrência.' },
  ];

  // Agrupa posição por coluna
  const posByStatus: Record<string, number> = {};
  for (const l of leadsSeed) {
    const position = posByStatus[l.status] ?? 0;
    posByStatus[l.status] = position + 1;
    await prisma.lead.create({
      data: {
        name: l.name,
        email: l.email,
        phone: l.phone,
        status: l.status,
        source: l.source,
        budget: l.budget,
        notes: l.notes,
        position,
        ownerId: user.id,
        propertyId:
          l.propertyIdx !== undefined ? properties[l.propertyIdx].id : null,
      },
    });
  }
  console.log(`✓ ${leadsSeed.length} leads distribuídos no funil`);
  console.log('\n🌱 Seed concluído. Login: demo@si.com / 123456');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
