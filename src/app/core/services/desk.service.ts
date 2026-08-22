import { Injectable, effect, signal } from '@angular/core';
import type { SpotState, VehicleType } from '@app/core/data/types';

/** Rascunho da entrada em digitação — sobrevive a um F5 no meio do movimento. */
export interface EntryDraft {
  plate: string;
  type: VehicleType;
  /** `null` = deixar o sistema sugerir a vaga. */
  spotId: number | null;
  note: string;
}

export const EMPTY_DRAFT: EntryDraft = { plate: '', type: 'carro', spotId: null, note: '' };

const STORAGE_KEY = 'pk-desk';

interface Persisted {
  lotId: number;
  draft: EntryDraft;
}

function load(): Persisted {
  const fallback: Persisted = { lotId: 1, draft: { ...EMPTY_DRAFT } };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { state?: Partial<Persisted> } & Partial<Persisted>;
      const s = parsed.state ?? parsed;
      return { lotId: s.lotId ?? fallback.lotId, draft: { ...EMPTY_DRAFT, ...(s.draft ?? {}) } };
    }
  } catch {}
  return fallback;
}

/**
 * Estado do balcão: unidade selecionada em toda a operação, filtros do pátio e
 * do mapa e o rascunho da entrada. Só `lotId` e `draft` são persistidos.
 */
@Injectable({ providedIn: 'root' })
export class DeskService {
  private initial = load();

  readonly lotId = signal(this.initial.lotId);
  /** Busca por placa na lista do pátio. */
  readonly search = signal('');
  /** Filtro por tipo de veículo — `todos` mostra tudo. */
  readonly typeFilter = signal<VehicleType | 'todos'>('todos');
  /** Filtros do mapa de vagas. */
  readonly stateFilter = signal<SpotState | 'todos'>('todos');
  readonly sectorFilter = signal<number | 'todos'>('todos');
  readonly draft = signal<EntryDraft>(this.initial.draft);

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ lotId: this.lotId(), draft: this.draft() }));
      } catch {}
    });
  }

  setLot(id: number) {
    this.lotId.set(id);
    this.sectorFilter.set('todos');
    this.draft.update((d) => ({ ...d, spotId: null }));
  }

  setSearch(value: string) {
    this.search.set(value);
  }

  setTypeFilter(value: VehicleType | 'todos') {
    this.typeFilter.set(value);
  }

  setStateFilter(value: SpotState | 'todos') {
    this.stateFilter.set(value);
  }

  setSectorFilter(value: number | 'todos') {
    this.sectorFilter.set(value);
  }

  patchDraft(patch: Partial<EntryDraft>) {
    this.draft.update((d) => ({ ...d, ...patch }));
  }

  resetDraft() {
    this.draft.set({ ...EMPTY_DRAFT });
  }

  clearFilters() {
    this.search.set('');
    this.typeFilter.set('todos');
    this.stateFilter.set('todos');
    this.sectorFilter.set('todos');
  }
}
