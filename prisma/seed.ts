import { PrismaClient, LeadSource, Priority } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const STAGES = [
  { name: 'Novo', color: '#64748b', category: 'OPEN' as const, probability: 10, rottingDays: 7 },
  { name: 'Em contato', color: '#3b82f6', category: 'OPEN' as const, probability: 25, rottingDays: 7 },
  { name: 'Qualificado', color: '#8b5cf6', category: 'OPEN' as const, probability: 50, rottingDays: 14 },
  { name: 'Negociação', color: '#f59e0b', category: 'OPEN' as const, probability: 75, rottingDays: 14 },
  { name: 'Ganho', color: '#10b981', category: 'WON' as const, probability: 100, rottingDays: null },
  { name: 'Perdido', color: '#ef4444', category: 'LOST' as const, probability: 0, rottingDays: null },
];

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

  // Reset idempotente
  await prisma.lead.deleteMany({ where: { ownerId: user.id } });
  await prisma.pipeline.deleteMany({ where: { ownerId: user.id } });
  await prisma.property.deleteMany({});

  // ── Pipeline padrão + etapas ────────────────────────────────────
  const pipeline = await prisma.pipeline.create({
    data: {
      name: 'Funil de Vendas',
      description: 'Funil principal de vendas de imóveis residenciais.',
      isDefault: true,
      ownerId: user.id,
      stages: { create: STAGES.map((s, i) => ({ ...s, position: i })) },
    },
    include: { stages: { orderBy: { position: 'asc' } } },
  });
  const stageByName = Object.fromEntries(
    pipeline.stages.map((s) => [s.name, s.id]),
  );
  console.log(`✓ Pipeline "${pipeline.name}" com ${pipeline.stages.length} etapas`);

  // ── Imóveis ─────────────────────────────────────────────────────
  const properties = await Promise.all(
    [
      { title: 'Apartamento 3 quartos no Batel', type: 'APARTMENT' as const, purpose: 'SALE' as const, price: 890000, bedrooms: 3, bathrooms: 2, area: 110, city: 'Curitiba', neighborhood: 'Batel', description: 'Alto padrão com varanda gourmet e 2 vagas.' },
      { title: 'Casa em condomínio - Santa Felicidade', type: 'HOUSE' as const, purpose: 'SALE' as const, price: 1250000, bedrooms: 4, bathrooms: 3, area: 240, city: 'Curitiba', neighborhood: 'Santa Felicidade', description: 'Casa com piscina em condomínio fechado.' },
      { title: 'Studio mobiliado no Centro', type: 'APARTMENT' as const, purpose: 'RENT' as const, price: 2200, bedrooms: 1, bathrooms: 1, area: 38, city: 'Curitiba', neighborhood: 'Centro', description: 'Studio mobiliado, ideal para investimento.' },
      { title: 'Sala comercial - Água Verde', type: 'COMMERCIAL' as const, purpose: 'RENT' as const, price: 3500, area: 65, city: 'Curitiba', neighborhood: 'Água Verde', description: 'Sala comercial com recepção.' },
      { title: 'Terreno 450m² - São José dos Pinhais', type: 'LAND' as const, purpose: 'SALE' as const, price: 380000, area: 450, city: 'São José dos Pinhais', neighborhood: 'Centro', description: 'Terreno plano em região de expansão.' },
    ].map((data) => prisma.property.create({ data })),
  );
  console.log(`✓ ${properties.length} imóveis criados`);

  // ── Leads distribuídos no funil ─────────────────────────────────
  const leadsSeed: Array<{
    name: string; email: string; phone: string; company?: string;
    stage: string; source: LeadSource; priority: Priority;
    budget?: number; tags?: string[]; days?: number; staleDays?: number;
    notes?: string; propertyIdx?: number;
  }> = [
    { name: 'Ana Paula Souza', email: 'ana@email.com', phone: '41 99999-0001', company: 'Souza Invest', stage: 'Novo', source: 'WEBSITE', priority: 'HIGH', budget: 900000, tags: ['investidor'], days: 30, propertyIdx: 0, notes: 'Veio pelo site, interesse no Batel.' },
    { name: 'Bruno Carvalho', email: 'bruno@email.com', phone: '41 99999-0002', stage: 'Novo', source: 'PORTAL', priority: 'LOW', budget: 400000, propertyIdx: 4 },
    { name: 'Carla Mendes', email: 'carla@email.com', phone: '41 99999-0003', company: 'Mendes & Cia', stage: 'Em contato', source: 'WHATSAPP', priority: 'MEDIUM', budget: 1200000, tags: ['casa', 'condomínio'], days: 20, staleDays: 12, propertyIdx: 1, notes: 'Retornar ligação na quinta.' },
    { name: 'Diego Lima', email: 'diego@email.com', phone: '41 99999-0004', stage: 'Em contato', source: 'REFERRAL', priority: 'MEDIUM', budget: 2500 },
    { name: 'Eduarda Rocha', email: 'edu@email.com', phone: '41 99999-0005', company: 'Rocha Holding', stage: 'Qualificado', source: 'WEBSITE', priority: 'HIGH', budget: 890000, tags: ['pré-aprovado'], days: 10, propertyIdx: 0, notes: 'Pré-aprovação bancária ok.' },
    { name: 'Felipe Antunes', email: 'felipe@email.com', phone: '41 99999-0006', stage: 'Qualificado', source: 'SOCIAL', priority: 'LOW', budget: 3500, propertyIdx: 3 },
    { name: 'Gabriela Nunes', email: 'gabi@email.com', phone: '41 99999-0007', company: 'GN Imóveis', stage: 'Negociação', source: 'PORTAL', priority: 'HIGH', budget: 1250000, tags: ['urgente'], days: 5, staleDays: 20, propertyIdx: 1, notes: 'Proposta enviada, aguardando.' },
    { name: 'Henrique Dias', email: 'henrique@email.com', phone: '41 99999-0008', stage: 'Ganho', source: 'REFERRAL', priority: 'MEDIUM', budget: 2200, propertyIdx: 2, notes: 'Contrato assinado!' },
    { name: 'Isabela Freitas', email: 'isa@email.com', phone: '41 99999-0009', stage: 'Perdido', source: 'WEBSITE', priority: 'LOW', budget: 380000, notes: 'Comprou com a concorrência.' },
  ];

  const posByStage: Record<string, number> = {};
  const leadByName: Record<string, string> = {};
  for (const l of leadsSeed) {
    const stageId = stageByName[l.stage];
    const position = posByStage[l.stage] ?? 0;
    posByStage[l.stage] = position + 1;
    const created = await prisma.lead.create({
      data: {
        name: l.name, email: l.email, phone: l.phone, company: l.company,
        source: l.source, priority: l.priority, budget: l.budget,
        notes: l.notes, tags: l.tags ?? [],
        expectedCloseDate: l.days
          ? new Date(Date.now() + l.days * 86400000)
          : null,
        stageChangedAt: l.staleDays
          ? new Date(Date.now() - l.staleDays * 86400000)
          : new Date(),
        position, ownerId: user.id, stageId,
        propertyId: l.propertyIdx !== undefined ? properties[l.propertyIdx].id : null,
      },
    });
    leadByName[l.name] = created.id;
  }
  console.log(`✓ ${leadsSeed.length} leads distribuídos no funil`);

  // ── Atividades / tarefas ────────────────────────────────────────
  const h = (n: number) => new Date(Date.now() + n * 3600000);
  const activities = [
    { lead: 'Gabriela Nunes', type: 'CALL' as const, title: 'Ligar para fechar a proposta', dueAt: h(-48) }, // atrasada
    { lead: 'Eduarda Rocha', type: 'MEETING' as const, title: 'Reunião de alinhamento', dueAt: h(3) }, // hoje
    { lead: 'Carla Mendes', type: 'VISIT' as const, title: 'Agendar visita ao imóvel', dueAt: h(48) }, // futura
    { lead: 'Ana Paula Souza', type: 'EMAIL' as const, title: 'Enviar opções de financiamento', dueAt: h(24) },
    { lead: 'Henrique Dias', type: 'TASK' as const, title: 'Coletar documentação do contrato', dueAt: h(-72), done: true },
  ];
  for (const a of activities) {
    await prisma.activity.create({
      data: {
        type: a.type, title: a.title, dueAt: a.dueAt,
        done: a.done ?? false, doneAt: a.done ? new Date() : null,
        leadId: leadByName[a.lead], ownerId: user.id,
      },
    });
  }
  console.log(`✓ ${activities.length} atividades criadas`);

  // ── Notificações ────────────────────────────────────────────────
  await prisma.notification.createMany({
    data: [
      { type: 'DEAL_WON', title: 'Negócio ganho! 🎉', message: '"Henrique Dias" foi marcado como ganho.', userId: user.id },
      { type: 'TASK', title: 'Tarefa atrasada', message: 'Ligar para fechar a proposta (Gabriela) está atrasada.', userId: user.id },
      { type: 'SYSTEM', title: 'Bem-vindo ao SI CRM', message: 'Explore o dashboard e o funil de vendas.', userId: user.id, read: true },
    ],
  });
  console.log('✓ 3 notificações criadas');

  // ── Automações ──────────────────────────────────────────────────
  await prisma.automationRule.createMany({
    data: [
      { name: 'Tarefa ao qualificar', trigger: 'STAGE_ENTERED', stageId: stageByName['Qualificado'], action: 'CREATE_TASK', taskTitle: 'Enviar proposta comercial', taskDueInDays: 2, ownerId: user.id },
      { name: 'Avisar nova negociação', trigger: 'STAGE_ENTERED', stageId: stageByName['Negociação'], action: 'NOTIFY', notifyMessage: 'Um lead entrou em negociação!', ownerId: user.id },
    ],
  });
  console.log('✓ 2 automações criadas');

  console.log('\n🌱 Seed concluído. Login: demo@si.com / 123456');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
