// src/app/[subdomain]/dashboard/[eventId]/page.tsx
import prisma from "@/lib/prisma";
import { notFound } from "next/navigation";
import Link from "next/link";
import LogoutButton from "@/components/auth/LogoutButton";
import EventStatusToggle from "./EventStatusToggle";
import GenerateCardsButton from "./GenerateCardsButton";
import { 
  Printer, Users, Megaphone, MonitorPlay, 
  ArrowLeft, Ticket, Building2, Wallet, Trophy, ShieldAlert, ArrowRight, Gift
} from "lucide-react";
import PrizeManager from "./PrizeManager";
import BonusManager from "./BonusManager";
import SponsorManager from "./SponsorManager";
import TicketPriceEditor from "./TicketPriceEditor";
import PriceTiersManager from "./PriceTiersManager";
import { priceForCard } from "@/lib/cardPricing";
import EventWizard from "./EventWizard";
import PixKeyEditor from "./PixKeyEditor"; // 👈 NOVO IMPORT

export default async function EventDashboardPage({
  params,
}: {
  params: Promise<{ subdomain: string; eventId: string }>;
}) {
  const { subdomain, eventId } = await params;

  const event = await prisma.event.findFirst({
    where: {
      id: eventId,
      tenant: { subdomain: subdomain },
    },
    include: {
      tenant: { select: { isDemo: true } },
      _count: {
        select: { cards: true, sponsors: true },
      },
      sponsors: true,
      priceTiers: { orderBy: { createdAt: 'asc' } },
      cards: {
        select: { isPaid: true, isSold: true, price: true, type: true }
      },
      prizes: { orderBy: { order: 'asc' } },
      bonusDraws: {
        orderBy: { createdAt: 'asc' },
        include: { sponsor: { select: { name: true } }, picks: { where: { status: 'WINNER' }, take: 1 } }
      },
      transactions: {
        select: { amount: true, eventStaffId: true }
      },
      staff: {
        include: { 
          user: { select: { name: true, username: true } }, 
          cards: { select: { id: true, isPaid: true, price: true } }
        },
        orderBy: { createdAt: 'desc' }
      }
    },
  });

  if (!event) notFound();

  // 💰 CÁLCULOS FINANCEIROS GLOBAIS
  const totalPaid = event.cards.filter(c => c.isPaid).length;
  
  const cardsRevenueCents = event.cards
    .filter(c => c.isPaid)
    // `??` (e não `||`): price 0 é cartela de demonstração e vale ZERO; null cai no preço do tipo dela.
    .reduce((sum, card) => sum + (card.price ?? priceForCard(card.type, event.ticketPrice, event.fullHousePrice) ?? event.ticketPrice), 0);

  const sponsorsRevenueCents = event.sponsors.reduce((sum, s) => sum + s.contribution, 0);
  const totalEmCaixaReal = (cardsRevenueCents + sponsorsRevenueCents) / 100;

  return (
    <div className="min-h-screen bg-[#0b0f14] text-slate-200 font-sans pb-20">
      
      {/* 🚀 HEADER PREMIUM */}
      <header className="sticky top-0 z-50 bg-[#0b0f14]/80 backdrop-blur-md border-b border-emerald-900/30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-4">
            <Link 
              href="/dashboard"
              className="p-2 bg-slate-800/50 hover:bg-slate-800 rounded-xl transition-colors text-slate-400 hover:text-white"
            >
              <ArrowLeft size={20} />
            </Link>

            <div>
              <h1 className="text-2xl font-black text-white tracking-wide">{event.name}</h1>
              <p className="text-emerald-500/70 text-sm font-bold uppercase tracking-widest">
                Centro de Comando
              </p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center justify-center gap-4">
            {/* data-demo-lock: só tem efeito na demonstração pública (src/components/demo/DemoShell.tsx) */}
            <div data-demo-lock="precos" className="contents">
              <TicketPriceEditor eventId={event.id} initialPrice={event.ticketPrice} />
              <TicketPriceEditor eventId={event.id} initialPrice={event.fullHousePrice} kind="FULL_HOUSE" />
            </div>
            
            <div className="hidden sm:block h-6 w-px bg-slate-700"></div>

            <div data-demo-lock="situacao" className="contents">
              <EventStatusToggle 
                eventId={event.id} 
                initialStatus={event.status} 
                tenantId={event.tenantId} 
                subdomain={subdomain} 
              />
            </div>
            <div className="h-6 w-px bg-slate-800"></div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 mt-8">
        
        {event.status === "DRAFT" && event._count.cards === 0 ? (
          <EventWizard event={event} prizes={event.prizes} sponsors={event.sponsors} />
        ) : (
          <>
            {/* 📊 ESTATÍSTICAS RÁPIDAS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div className="bg-[#111827] border border-emerald-500/30 p-6 rounded-3xl shadow-xl flex items-center gap-6">
                <div className="w-14 h-14 rounded-2xl bg-emerald-900/40 text-emerald-400 flex items-center justify-center shrink-0">
                  <span className="text-2xl font-black">R$</span>
                </div>
                <div>
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">Total em Caixa</p>
                  <p className="text-2xl font-black text-white">
                    {totalEmCaixaReal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              <div className="bg-[#111827] border border-emerald-900/30 p-6 rounded-3xl shadow-xl flex items-center gap-6">
                <div className="w-14 h-14 rounded-2xl bg-emerald-900/40 text-emerald-400 flex items-center justify-center shrink-0">
                  <Ticket size={28} />
                </div>
                <div>
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">Cartelas Pagas</p>
                  <p className="text-2xl font-black text-white">
                    {totalPaid} <span className="text-sm text-slate-500 font-normal">/ {event._count.cards}</span>
                  </p>
                </div>
              </div>

              <div className="bg-[#111827] border border-amber-900/30 p-6 rounded-3xl shadow-xl flex items-center gap-6">
                <div className="w-14 h-14 rounded-2xl bg-amber-900/40 text-amber-400 flex items-center justify-center shrink-0">
                  <Building2 size={28} />
                </div>
                <div>
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">Patrocinadores</p>
                  <p className="text-2xl font-black text-white">{event._count.sponsors}</p>
                </div>
              </div>

              <div className="bg-[#111827] border border-blue-900/30 p-6 rounded-3xl shadow-xl flex items-center gap-6">
                <div className="w-14 h-14 rounded-2xl bg-blue-900/40 text-blue-400 flex items-center justify-center shrink-0">
                  <Users size={28} />
                </div>
                <div>
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">Equipe na Escala</p>
                  <p className="text-2xl font-black text-white">{event.staff.length}</p> 
                </div>
              </div>
            </div>

            {/* 💰 FASES DE PREÇO (só o admin define; o caixa apenas aplica) */}
            <div data-demo-lock="fases">
            <PriceTiersManager
              eventId={event.id}
              defaultQuina={event.ticketPrice}
              defaultFull={event.fullHousePrice}
              tiers={event.priceTiers.map((t) => ({
                id: t.id,
                name: t.name,
                quinaPrice: t.quinaPrice,
                fullHousePrice: t.fullHousePrice,
                startsAt: t.startsAt ? t.startsAt.toISOString() : null,
              }))}
            />
            </div>

            {/* 🧩 BENTO GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="lg:col-span-2 bg-[#111827] border border-emerald-900/30 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 blur-[100px] rounded-full"></div>
                <div className="flex items-center gap-3 mb-8">
                  <Printer className="text-emerald-400" size={28} />
                  <h2 className="text-2xl font-black text-white">Fábrica de Cartelas</h2>
                </div>
                <p className="text-slate-400 mb-8 max-w-xl">
                  Gere lotes matematicamente seguros e imprima em diferentes formatos.
                </p>
                <div data-demo-lock="cartelas" className="bg-[#0b0f14] p-6 rounded-2xl border border-slate-800">
                  <GenerateCardsButton eventId={event.id} eventName={event.name} fullHousePrice={event.fullHousePrice} />
                </div>
              </div>

              <div className="lg:col-span-1 bg-gradient-to-br from-[#111827] to-[#0d131a] border border-amber-900/30 rounded-3xl p-8 shadow-2xl flex flex-col h-[400px]">
                <div className="flex items-center gap-3 mb-6 shrink-0">
                  <Megaphone className="text-amber-400" size={28} />
                  <h2 className="text-xl font-black text-white">Patrocinadores</h2>
                </div>
                <div data-demo-lock="patrocinadores" className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                  <SponsorManager eventId={event.id} initialSponsors={event.sponsors} />
                </div>
              </div>

              <div className="lg:col-span-2 bg-[#111827] border border-violet-900/30 rounded-3xl p-8 shadow-2xl flex flex-col h-[400px]">
                <div className="flex items-center gap-3 mb-6 shrink-0">
                  <Trophy className="text-violet-400" size={28} />
                  <div>
                    <h2 className="text-xl font-black text-white">Gestão de Rodadas</h2>
                    <p className="text-slate-500 text-xs mt-1">Configure os prêmios e patrocinadores</p>
                  </div>
                </div>
                <div data-demo-lock="rodadas" className="flex-1 overflow-hidden">
                  <PrizeManager eventId={event.id} initialPrizes={event.prizes} sponsors={event.sponsors} />
                </div>
              </div>

              {/* RODADA BÔNUS (opcional): sorteio de uma cartela entre os bingos */}
              <div className="lg:col-span-1 bg-[#111827] border border-violet-900/30 rounded-3xl p-8 shadow-2xl flex flex-col h-[400px]">
                <div className="flex items-center gap-3 mb-4 shrink-0">
                  <Gift className="text-violet-400" size={28} />
                  <div>
                    <h2 className="text-xl font-black text-white">Rodadas Bônus</h2>
                    <p className="text-slate-500 text-xs mt-1">Sorteio de uma cartela entre os bingos</p>
                  </div>
                </div>
                <div data-demo-lock="bonus" className="flex-1 min-h-0">
                  <BonusManager
                    eventId={event.id}
                    sponsors={event.sponsors.map((s) => ({ id: s.id, name: s.name }))}
                    items={event.bonusDraws.map((b) => ({
                      id: b.id,
                      prizeName: b.prizeName,
                      cardFilter: b.cardFilter,
                      status: b.status,
                      sponsorName: b.sponsor?.name ?? null,
                      winnerName: b.picks[0]?.winnerName ?? null,
                      winnerCard: b.picks[0]?.cardShortId ?? null,
                    }))}
                  />
                </div>
              </div>

              {/* MÓDULO 3: GESTÃO DE EQUIPE */}
              <div className="lg:col-span-2 bg-gradient-to-br from-[#111827] to-[#0d131a] border border-blue-900/50 rounded-3xl p-8 shadow-2xl flex flex-col justify-center h-[400px] relative overflow-hidden group">
                <div className="absolute -top-24 -left-24 w-64 h-64 bg-blue-500/10 blur-[100px] rounded-full"></div>
                <div className="relative z-10 text-center flex flex-col items-center">
                  <div className="w-20 h-20 bg-blue-900/30 text-blue-400 rounded-full flex items-center justify-center mb-6 border border-blue-500/20 group-hover:scale-110 transition-transform duration-500">
                    <Users size={40} />
                  </div>
                  <h2 className="text-3xl font-black text-white mb-4">Equipe do evento</h2>
                  <p className="text-slate-400 mb-8 max-w-md">
                    Monte a equipe deste evento: escolha quem trabalha nele e o que cada pessoa pode fazer. Dá para trazer a equipe de outro evento de uma vez.
                  </p>
                  <Link 
                     href={`/dashboard/${event.id}/equipe`} 
                    className="flex items-center gap-3 bg-blue-600 hover:bg-blue-500 text-white font-black py-4 px-8 rounded-xl transition-all shadow-[0_0_30px_rgba(37,99,235,0.3)] hover:shadow-[0_0_50px_rgba(37,99,235,0.5)]"
                  >
                    Montar a equipe do evento <ArrowRight size={20} />
                  </Link>
                  <Link href="/dashboard/equipe" className="mt-4 text-xs font-bold text-slate-500 hover:text-slate-300 underline underline-offset-2">
                    Central de Voluntários (todos os eventos)
                  </Link>
                </div>
              </div>

              {/* CARD DA TESOURARIA (Adicione import { Wallet } from "lucide-react" no topo do arquivo) */}
              <div className="bg-gradient-to-br from-[#111827] to-[#0d131a] border border-emerald-900/50 rounded-3xl p-8 relative overflow-hidden group hover:border-emerald-500/50 transition-all">
                <div className="absolute -top-16 -right-16 w-40 h-40 bg-emerald-500/10 blur-[50px] rounded-full transition-transform group-hover:scale-150"></div>
                
                <div className="flex items-center gap-4 mb-6 relative z-10">
                  <div className="p-3 bg-emerald-900/30 text-emerald-400 rounded-xl border border-emerald-500/20">
                    <Wallet size={24} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white">Tesouraria do Evento</h3>
                    <p className="text-slate-400 text-xs mt-1">Gestão de lotes e estoque de cartelas</p>
                  </div>
                </div>

                <Link
                  href={`/dashboard/${event.id}/tesouraria`}
                  className="flex items-center justify-center gap-2 w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black py-4 rounded-xl text-center transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)] hover:shadow-[0_0_40px_rgba(16,185,129,0.4)] relative z-10"
                >
                  Abrir Tesouraria
                </Link>
              </div>

              {/* 💵 MÓDULO 4: AUDITORIA DE VENDAS */}
              <div className="lg:col-span-1 bg-[#111827] border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col h-[400px]">
                <div className="flex items-center gap-3 mb-6 shrink-0">
                  <Wallet className="text-emerald-400" size={28} />
                  <div>
                    <h2 className="text-xl font-black text-white">Auditoria PDV</h2>
                    <p className="text-slate-500 text-xs mt-1">Vendas reais no caixa</p>
                  </div>
                </div>
                
                <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-2">
                  {event.staff.length === 0 ? (
                    <p className="text-slate-500 text-sm text-center py-4">Nenhuma equipe alocada.</p>
                  ) : (
                    event.staff.map((member) => {
                      const totalAssignedCards = member.cards.length;
                      const memberTransactions = event.transactions.filter(t => t.eventStaffId === member.id);
                      const pdvSalesCount = memberTransactions.length;
                      const pdvRevenueInCents = memberTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);

                      if (totalAssignedCards === 0 && pdvSalesCount === 0) return null;

                      const salesProgress = totalAssignedCards > 0 
                        ? Math.min(100, (pdvSalesCount / totalAssignedCards) * 100) 
                        : 0;

                      return (
                        <div key={member.id} className="flex flex-col p-4 bg-black/20 rounded-xl border border-slate-800 gap-3">
                          <div className="flex justify-between items-center">
                            <p className="text-sm font-bold text-slate-200 truncate max-w-[120px]">{member.user.name}</p>
                            <p className="text-emerald-400 font-black text-sm">
                              R$ {(pdvRevenueInCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                          </div>
                          
                          <div className="flex justify-between items-center text-[10px] uppercase font-bold tracking-wider">
                            <span className="text-slate-500">{totalAssignedCards} no Bolso</span>
                            <span className="text-emerald-500/70">{pdvSalesCount} Vendas (PDV)</span>
                          </div>
                          
                          {totalAssignedCards > 0 && (
                            <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-emerald-500 h-full rounded-full transition-all duration-1000" 
                                style={{ width: `${salesProgress}%` }}
                              ></div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 💳 INJEÇÃO DO MÓDULO PIX */}
              <div data-demo-lock="pix" className="col-span-full">
                {/* Aqui presumimos que no seu banco (Prisma), a chave pix foi nomeada como pixKey no modelo Event. 
                    Se for outro nome (ex: pix), altere 'event.pixKey' de acordo. */}
                <PixKeyEditor eventId={event.id} initialPixKey={(event as any).pixKey || null} />
              </div>

              {/* MÓDULO 5: LINKS RÁPIDOS E AÇÕES GLOBAIS */}
              <div className="lg:col-span-3 bg-[#111827] border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col gap-6 relative overflow-hidden">
                <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-blue-500/5 blur-[120px] rounded-full pointer-events-none"></div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <MonitorPlay className="text-slate-300" size={24} />
                      <h2 className="text-xl font-black text-white">Área de Testes & Links Operacionais</h2>
                    </div>
                    <p className="text-slate-400 text-sm max-w-2xl">
                      Acesse ferramentas externas do evento: mesa de sorteio, painel do telão, validador de cartelas e o fechamento de caixa detalhado.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full relative z-10">
                  <a 
                    href="/live" 
                    target="_blank"
                    className="bg-slate-800 hover:bg-slate-700 text-white font-bold py-4 px-6 rounded-xl transition-all text-center flex items-center justify-center gap-2 border border-slate-700"
                  >
                    Mesa Locutor
                  </a>
                  
                  <a 
                    href={`/projector?event=${event.id}`} 
                    target="_blank"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 px-6 rounded-xl transition-all shadow-lg shadow-emerald-900/20 text-center flex items-center justify-center gap-2"
                  >
                    Abrir Telão
                  </a>

                  <a 
                    href={`/verify?event=${event.id}`}
                    target="_blank"
                    className="bg-violet-600 hover:bg-violet-500 text-white font-bold py-4 px-6 rounded-xl transition-all text-center flex items-center justify-center gap-2 border border-violet-500/30"
                  >
                    🔎 Verificador
                  </a>
                  
                  {!event.tenant.isDemo && (
                  <form action={async () => {
                    "use server";
                    const { activateDemoMode } = await import("@/actions/event");
                    await activateDemoMode(event.id);
                  }}>
                    <button 
                      type="submit"
                      className="w-full bg-pink-600 hover:bg-pink-500 text-white font-bold py-4 px-6 rounded-xl transition-all shadow-lg shadow-pink-900/20 text-center flex items-center justify-center gap-2"
                    >
                      ✨ Validar Todas (Demo)
                    </button>
                  </form>
                  )}
                  <a
                    href={`/dashboard/${event.id}/resultados`}
                    className="col-span-full sm:col-span-2 lg:col-span-4 bg-sky-600 hover:bg-sky-500 text-white font-bold py-4 px-6 rounded-xl transition-all text-center flex items-center justify-center gap-2 shadow-lg shadow-sky-900/20 mt-2"
                  >
                    📊 Painel de Resultados
                  </a>

                  <a
                    href={`/dashboard/${event.id}/patrocinadores`}
                    target="_blank"
                    className="col-span-full sm:col-span-2 lg:col-span-4 bg-amber-600 hover:bg-amber-500 text-white font-bold py-4 px-6 rounded-xl transition-all text-center flex items-center justify-center gap-2 shadow-lg shadow-amber-900/20 mt-2"
                  >
                    📣 Relatório de Patrocinadores
                  </a>


                  <a 
                    href={`/dashboard/${event.id}/relatorio`} 
                    target="_blank"
                    className="col-span-full sm:col-span-2 lg:col-span-4 bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 px-6 rounded-xl transition-all text-center flex items-center justify-center gap-2 shadow-lg shadow-blue-900/20 mt-2"
                  >
                    📄 Fechar Caixa Definitivo
                  </a>
                </div>
              </div>

            </div>
          </>
        )}

        {/* 🌟 FOOTER */}
        <footer className="mt-20 border-t border-slate-800/50 pt-12 pb-8 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 bg-gradient-to-br from-emerald-500/20 to-emerald-900/20 rounded-2xl flex items-center justify-center text-emerald-400 mb-6 border border-emerald-500/20 shadow-[0_0_40px_rgba(16,185,129,0.1)]">
            <ShieldAlert size={28} /> 
          </div>
          
          <h3 className="text-2xl font-black text-white tracking-[0.2em] uppercase mb-3">Ação Leve</h3>
          <p className="text-slate-500 text-sm mb-8 max-w-md leading-relaxed">
            Tecnologia antifraude e transparência financeira para eventos beneficentes de alto padrão.
          </p>
          
          <div className="flex items-center gap-3 text-xs font-bold text-slate-500 bg-black/40 px-5 py-2.5 rounded-full border border-slate-800/80 shadow-inner">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            SISTEMA OPERACIONAL E PROTEGIDO
          </div>
        </footer>

      </main>
    </div>
  );
}
