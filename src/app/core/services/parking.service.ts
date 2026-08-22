import { Injectable, effect, signal } from '@angular/core';
import { CASH_MOVES, LOTS, RATES, SPOTS, SUBSCRIBERS, TICKETS } from '@app/core/data/mock';
import {
  computeCharge,
  isValidPlate,
  monthKey,
  normalizePlate,
  rateFor,
  subscriberByPlate,
  suggestSpot,
  ticketByPlate,
  ticketOnSpot,
} from '@app/core/data/query';
import type {
  CashKind,
  CashMove,
  ChargeResult,
  Lot,
  PayMethod,
  Rate,
  Spot,
  Subscriber,
  Ticket,
  VehicleType,
} from '@app/core/data/types';

const nextId = (rows: { id: number }[]) => (rows.length ? Math.max(...rows.map((r) => r.id)) + 1 : 1);

export type EntryError = 'invalidPlate' | 'plateInside' | 'noSpot' | 'spotTaken' | 'spotBlocked';

export interface EntryInput {
  lotId: number;
  plate: string;
  type: VehicleType;
  /** `null` deixa o sistema escolher a vaga livre mais próxima. */
  spotId?: number | null;
  note?: string;
}

export interface EntryResult {
  ok: boolean;
  error?: EntryError;
  ticket?: Ticket;
  spot?: Spot;
  subscriber?: Subscriber;
}

export interface ExitResult {
  ok: boolean;
  ticket?: Ticket;
  charge?: ChargeResult;
}

export interface NewSubscriberInput {
  lotId: number;
  name: string;
  document: string;
  phone: string;
  plate: string;
  type: VehicleType;
  plan: Subscriber['plan'];
  spotId: number | null;
  price: number;
  dueDay: number;
  active: boolean;
}

const STORAGE_KEY = 'pk-data';
const STORAGE_VERSION = 1;

interface Persisted {
  lots: Lot[];
  spots: Spot[];
  tickets: Ticket[];
  subscribers: Subscriber[];
  rates: Rate[];
  cash: CashMove[];
}

const seed = (): Persisted => ({
  lots: LOTS,
  spots: SPOTS,
  tickets: TICKETS,
  subscribers: SUBSCRIBERS,
  rates: RATES,
  cash: CASH_MOVES,
});

function load(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { version?: number; state?: Partial<Persisted> } & Partial<Persisted>;
      if (parsed.version === STORAGE_VERSION) {
        const s = parsed.state ?? parsed;
        if (s.lots && s.spots && s.tickets && s.subscribers && s.rates && s.cash) {
          return s as Persisted;
        }
      }
    }
  } catch {}
  return seed();
}

/**
 * Estado do estacionamento — unidades, vagas, tickets, mensalistas, tarifas e
 * caixa. Nada de ocupação gravada: quem responde por isso é `query.ts`.
 */
@Injectable({ providedIn: 'root' })
export class ParkingService {
  private initial = load();

  readonly lots = signal<Lot[]>(this.initial.lots);
  readonly spots = signal<Spot[]>(this.initial.spots);
  readonly tickets = signal<Ticket[]>(this.initial.tickets);
  readonly subscribers = signal<Subscriber[]>(this.initial.subscribers);
  readonly rates = signal<Rate[]>(this.initial.rates);
  readonly cash = signal<CashMove[]>(this.initial.cash);

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            version: STORAGE_VERSION,
            state: {
              lots: this.lots(),
              spots: this.spots(),
              tickets: this.tickets(),
              subscribers: this.subscribers(),
              rates: this.rates(),
              cash: this.cash(),
            },
          })
        );
      } catch {}
    });
  }

  // -----------------------------------------------------------------------
  // Entrada de veículo
  // -----------------------------------------------------------------------
  enterVehicle({ lotId, plate, type, spotId = null, note = '' }: EntryInput): EntryResult {
    const normalized = normalizePlate(plate);
    if (!isValidPlate(normalized)) return { ok: false, error: 'invalidPlate' };

    const spots = this.spots();
    const tickets = this.tickets();
    if (ticketByPlate(tickets, normalized)) return { ok: false, error: 'plateInside' };

    let spot: Spot | undefined;
    if (spotId) {
      spot = spots.find((s) => s.id === spotId);
      if (!spot) return { ok: false, error: 'noSpot' };
      if (spot.state === 'bloqueada') return { ok: false, error: 'spotBlocked' };
      if (ticketOnSpot(tickets, spot.id)) return { ok: false, error: 'spotTaken' };
    } else {
      const lot = this.lots().find((l) => l.id === lotId);
      spot = suggestSpot(spots, tickets, lotId, type, lot) ?? undefined;
      if (!spot) return { ok: false, error: 'noSpot' };
    }

    const subscriber = subscriberByPlate(this.subscribers(), normalized);
    const ticket: Ticket = {
      id: nextId(tickets),
      lotId,
      spotId: spot.id,
      plate: normalized,
      type,
      entryAt: new Date().toISOString(),
      exitAt: null,
      amount: null,
      method: null,
      subscriberId: subscriber ? subscriber.id : null,
      note,
    };
    this.tickets.set([ticket, ...tickets]);
    return { ok: true, ticket, spot, subscriber };
  }

  // -----------------------------------------------------------------------
  // Saída de veículo — o valor sai da tarifa, mensalista sai zerado
  // -----------------------------------------------------------------------
  exitVehicle(ticketId: number, method: PayMethod): ExitResult {
    const tickets = this.tickets();
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket || ticket.exitAt) return { ok: false };

    const exitAt = new Date().toISOString();
    const isSubscriber = ticket.subscriberId !== null;
    const charge = computeCharge({
      rate: rateFor(this.rates(), ticket.lotId, ticket.type),
      entryAt: ticket.entryAt,
      exitAt,
      isSubscriber,
    });

    const finalMethod: PayMethod = isSubscriber ? 'mensalista' : method;
    const closed: Ticket = { ...ticket, exitAt, amount: charge.total, method: finalMethod };

    // Mensalista não gera dinheiro novo no caixa; isento por tolerância
    // também não. Só o que foi efetivamente cobrado vira movimento.
    const cash = this.cash();
    const moves = [...cash];
    if (!isSubscriber && charge.total > 0) {
      moves.unshift({
        id: nextId(cash),
        lotId: ticket.lotId,
        at: exitAt,
        kind: 'entrada',
        amount: charge.total,
        method: finalMethod,
        ticketId: ticket.id,
        note: '',
      });
    }

    this.tickets.set(tickets.map((t) => (t.id === ticketId ? closed : t)));
    this.cash.set(moves);
    return { ok: true, ticket: closed, charge };
  }

  /** Prévia do valor sem encerrar o ticket — alimenta a memória de cálculo. */
  quote(ticketId: number, at: string | null = null): ChargeResult | null {
    const ticket = this.tickets().find((t) => t.id === ticketId);
    if (!ticket) return null;
    return computeCharge({
      rate: rateFor(this.rates(), ticket.lotId, ticket.type),
      entryAt: ticket.entryAt,
      exitAt: at ?? ticket.exitAt ?? null,
      isSubscriber: ticket.subscriberId !== null,
    });
  }

  moveTicket(ticketId: number, spotId: number): boolean {
    const tickets = this.tickets();
    const ticket = tickets.find((t) => t.id === ticketId);
    const spot = this.spots().find((s) => s.id === spotId);
    if (!ticket || ticket.exitAt || !spot) return false;
    if (spot.state === 'bloqueada' || ticketOnSpot(tickets, spotId)) return false;
    this.tickets.set(tickets.map((t) => (t.id === ticketId ? { ...t, spotId } : t)));
    return true;
  }

  // -----------------------------------------------------------------------
  // Vagas
  // -----------------------------------------------------------------------
  setSpotState(spotId: number, state: Spot['state']) {
    this.spots.set(this.spots().map((s) => (s.id === spotId ? { ...s, state } : s)));
  }

  toggleBlock(spotId: number) {
    const spot = this.spots().find((s) => s.id === spotId);
    if (!spot) return;
    const next: Spot['state'] =
      spot.state === 'bloqueada' ? (spot.subscriberId ? 'mensalista' : 'livre') : 'bloqueada';
    this.setSpotState(spotId, next);
  }

  // -----------------------------------------------------------------------
  // Mensalistas
  // -----------------------------------------------------------------------
  addSubscriber(input: NewSubscriberInput): Subscriber {
    const subscribers = this.subscribers();
    const row: Subscriber = {
      id: nextId(subscribers),
      lotId: input.lotId,
      name: input.name,
      document: input.document,
      phone: input.phone,
      plate: normalizePlate(input.plate),
      type: input.type,
      plan: input.plan,
      spotId: input.spotId,
      price: input.price,
      dueDay: input.dueDay,
      since: new Date().toISOString(),
      active: input.active,
      paidMonths: [],
    };
    if (input.spotId) {
      this.spots.set(
        this.spots().map((s) =>
          s.id === input.spotId ? { ...s, state: 'mensalista' as const, subscriberId: row.id } : s
        )
      );
    }
    this.subscribers.set([row, ...subscribers]);
    return row;
  }

  updateSubscriber(id: number, patch: Partial<Subscriber>) {
    const subscribers = this.subscribers();
    const before = subscribers.find((s) => s.id === id);
    const merged = subscribers.map((s) =>
      s.id === id ? { ...s, ...patch, plate: patch.plate ? normalizePlate(patch.plate) : s.plate } : s
    );
    if (before && patch.spotId !== undefined && patch.spotId !== before.spotId) {
      this.spots.set(
        this.spots().map((s) => {
          if (s.id === before.spotId) return { ...s, state: 'livre' as const, subscriberId: null };
          if (s.id === patch.spotId) return { ...s, state: 'mensalista' as const, subscriberId: id };
          return s;
        })
      );
    }
    this.subscribers.set(merged);
  }

  removeSubscriber(id: number) {
    this.subscribers.set(this.subscribers().filter((s) => s.id !== id));
    this.spots.set(
      this.spots().map((s) => (s.subscriberId === id ? { ...s, state: 'livre' as const, subscriberId: null } : s))
    );
  }

  /** Cobrança do mês: marca a competência e lança a entrada no caixa. */
  chargeSubscriber(id: number, method: PayMethod): boolean {
    const subscribers = this.subscribers();
    const sub = subscribers.find((s) => s.id === id);
    if (!sub) return false;
    const key = monthKey();
    if (sub.paidMonths.includes(key)) return false;
    const cash = this.cash();
    const move: CashMove = {
      id: nextId(cash),
      lotId: sub.lotId,
      at: new Date().toISOString(),
      kind: 'entrada',
      amount: sub.price,
      method,
      ticketId: null,
      note: '#subscriptionFee',
    };
    this.subscribers.set(
      subscribers.map((s) => (s.id === id ? { ...s, paidMonths: [...s.paidMonths, key] } : s))
    );
    this.cash.set([move, ...cash]);
    return true;
  }

  // -----------------------------------------------------------------------
  // Tarifas
  // -----------------------------------------------------------------------
  updateRate(id: number, patch: Partial<Rate>) {
    this.rates.set(this.rates().map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  // -----------------------------------------------------------------------
  // Caixa
  // -----------------------------------------------------------------------
  addCashMove(input: { lotId: number; kind: CashKind; amount: number; method: PayMethod; note: string }): CashMove {
    const cash = this.cash();
    // Sangria sempre sai negativa para o fechamento fechar somando tudo.
    const signed = input.kind === 'sangria' ? -Math.abs(input.amount) : input.amount;
    const move: CashMove = {
      id: nextId(cash),
      lotId: input.lotId,
      at: new Date().toISOString(),
      kind: input.kind,
      amount: signed,
      method: input.method,
      ticketId: null,
      note: input.note,
    };
    this.cash.set([move, ...cash]);
    return move;
  }

  resetDemo() {
    const fresh = seed();
    this.lots.set(fresh.lots);
    this.spots.set(fresh.spots);
    this.tickets.set(fresh.tickets);
    this.subscribers.set(fresh.subscribers);
    this.rates.set(fresh.rates);
    this.cash.set(fresh.cash);
  }
}
