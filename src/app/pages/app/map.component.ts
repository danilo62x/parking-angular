import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { DrawerComponent } from '@app/components/ui/drawer.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { SpotMapComponent } from '@app/components/pk/spot-map.component';
import { SpotLegendComponent } from '@app/components/pk/spot-legend.component';
import { OccupancyBarComponent } from '@app/components/pk/occupancy-bar.component';
import { PlateTagComponent } from '@app/components/pk/plate-tag.component';
import { VehicleTagComponent } from '@app/components/pk/vehicle-tag.component';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import { UiService } from '@app/core/services/ui.service';
import { ClockService } from '@app/core/services/clock.service';
import {
  computeCharge,
  effectiveState,
  formatStay,
  lotById,
  occupancyOfLot,
  rateFor,
  sectorOf,
  spotsOfLot,
  stayMinutes,
  subscriberById,
  ticketOnSpot,
} from '@app/core/data/query';
import { formatCurrency, formatDateTime } from '@app/lib/format';
import { SPOT_STATE_STYLE, floorKey } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePageTitle } from '@app/core/page-title';
import type { Spot, SpotState } from '@app/core/data/types';

@Component({
  selector: 'app-map-page',
  standalone: true,
  imports: [
    TranslocoModule,
    PageHeaderComponent,
    IconComponent,
    DrawerComponent,
    EmptyStateComponent,
    FilterSelectComponent,
    SpotMapComponent,
    SpotLegendComponent,
    OccupancyBarComponent,
    PlateTagComponent,
    VehicleTagComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header
        [title]="t('map.title')"
        [subtitle]="t('map.subtitle', { lot: lotName() })"
        [hasAction]="false"
      />

      <div class="surface-card mb-5 rounded-2xl border p-4">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div class="min-w-0 flex-1"><app-occupancy-bar [occupancy]="occupancy()" /></div>
          <div class="shrink-0">
            <app-filter-select
              [value]="sectorFilterValue()"
              (valueChange)="onSector($event)"
              [label]="t('map.sectorFilter')"
            >
              <option value="todos">{{ t('common.all') }}</option>
              @for (sector of sectorOptions(); track sector.id) {
                <option [value]="sector.id">
                  {{ sector.name }} — {{ t('map.floor.' + sector.floorKey, sector.floorParams) }}
                </option>
              }
            </app-filter-select>
          </div>
        </div>
        <div class="mt-4 border-t border-themed pt-4">
          <app-spot-legend
            [value]="desk.stateFilter()"
            [interactive]="true"
            (changed)="desk.setStateFilter($event)"
          />
        </div>
      </div>

      @if (!visibleLot() || lotSpots().length === 0) {
        <div class="surface-card rounded-2xl border">
          <app-empty-state icon="grid" [title]="t('map.emptyTitle')" [description]="t('map.emptyDesc')" />
        </div>
      } @else {
        <div class="max-h-[70vh] overflow-y-auto pr-1">
          <app-spot-map
            [lot]="visibleLot()!"
            [spots]="lotSpots()"
            [tickets]="parking.tickets()"
            [highlight]="desk.stateFilter()"
            [selectedId]="current()?.id ?? null"
            [interactive]="true"
            (selected)="selected.set($event)"
          />
        </div>
      }

      <!-- ---------------- Detalhe da vaga ---------------- -->
      <app-drawer
        [open]="current() !== null"
        (closed)="selected.set(null)"
        [title]="current() ? t('map.spotTitle', { code: current()!.code }) : ''"
        [subtitle]="drawerSubtitle()"
        [hasFooter]="current() !== null"
      >
        @if (current(); as spot) {
          @if (currentState(); as state) {
            <div class="space-y-5">
              <div class="flex items-center gap-3">
                <span
                  [class]="
                    'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border text-sm font-bold ' +
                    stateStyle().chip
                  "
                >
                  {{ spot.code }}
                </span>
                <div class="min-w-0">
                  <span
                    [class]="
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ' +
                      stateStyle().badge
                    "
                  >
                    <span [class]="'h-1.5 w-1.5 rounded-full ' + stateStyle().dot"></span>
                    {{ t('spotState.' + state) }}
                  </span>
                  <p class="mt-1 truncate text-xs text-muted">
                    {{ t('map.floor.' + currentFloor().key, currentFloor().params) }}
                  </p>
                </div>
              </div>

              @if (currentTicket(); as ticket) {
                @if (currentCharge(); as charge) {
                  <section class="rounded-xl border border-themed p-4">
                    <h3 class="mb-3 text-sm font-semibold text-heading">{{ t('map.currentVehicle') }}</h3>
                    <div class="flex flex-wrap items-center gap-2">
                      <app-plate-tag [plate]="ticket.plate" />
                      <app-vehicle-tag [type]="ticket.type" />
                    </div>
                    <dl class="mt-3 space-y-2 text-sm">
                      <div class="flex justify-between gap-3">
                        <dt class="text-muted">{{ t('yard.entryAt') }}</dt>
                        <dd class="text-heading">{{ currentEntryAt() }}</dd>
                      </div>
                      <div class="flex justify-between gap-3">
                        <dt class="text-muted">{{ t('yard.stay') }}</dt>
                        <dd class="font-mono text-heading">{{ currentStay() }}</dd>
                      </div>
                      <div class="flex justify-between gap-3">
                        <dt class="text-muted">{{ t('yard.due') }}</dt>
                        <dd class="font-semibold text-heading">
                          {{ charge.subscriber || charge.withinTolerance ? t('charge.free') : money(charge.total) }}
                        </dd>
                      </div>
                    </dl>
                  </section>
                }
              }

              @if (currentSub(); as sub) {
                <section class="rounded-xl border border-themed p-4">
                  <h3 class="mb-2 text-sm font-semibold text-heading">{{ t('map.fixedSpot') }}</h3>
                  <p class="text-sm text-body">{{ sub.name }}</p>
                  <p class="mt-1 text-xs text-muted">
                    {{ t('plans.planNames.' + sub.plan) }} · {{ money(sub.price) }}
                  </p>
                </section>
              }

              @if (state === 'livre') {
                <p
                  class="rounded-xl bg-success-50 px-4 py-3 text-sm text-success-700 dark:bg-success-500/15 dark:text-success-500"
                >
                  {{ t('map.freeHint') }}
                </p>
              }
              @if (state === 'bloqueada') {
                <p class="rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                  {{ t('map.blockedHint') }}
                </p>
              }
            </div>
          }
        }

        <ng-container drawerFooter>
          @if (current(); as spot) {
            <div class="flex flex-wrap gap-2">
              @if (currentState() === 'livre') {
                <button
                  type="button"
                  (click)="registerEntryHere(spot)"
                  class="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  <app-icon name="log-in" [size]="16" />
                  {{ t('map.entryHere') }}
                </button>
              }
              @if (currentState() === 'ocupada') {
                <button
                  type="button"
                  (click)="goToExit()"
                  class="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  <app-icon name="log-out" [size]="16" />
                  {{ t('map.goToExit') }}
                </button>
              }
              @if (currentState() === 'reservada') {
                <button
                  type="button"
                  (click)="release(spot)"
                  class="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:text-heading"
                >
                  <app-icon name="unlock" [size]="16" />
                  {{ t('map.release') }}
                </button>
              }
              @if (currentState() !== 'ocupada') {
                <button
                  type="button"
                  (click)="toggleBlock(spot)"
                  class="flex h-10 items-center justify-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:text-heading"
                >
                  <app-icon [name]="currentState() === 'bloqueada' ? 'unlock' : 'lock'" [size]="16" />
                  {{ currentState() === 'bloqueada' ? t('map.unblock') : t('map.block') }}
                </button>
              }
            </div>
          }
        </ng-container>
      </app-drawer>
    </div>
  `,
})
export class MapPageComponent {
  protected parking = inject(ParkingService);
  protected desk = inject(DeskService);
  private ui = inject(UiService);
  private clock = inject(ClockService);
  private router = inject(Router);
  private transloco = inject(TranslocoService);
  private lang = activeLang();

  protected readonly selected = signal<Spot | null>(null);

  constructor() {
    usePageTitle('map.title');
  }

  protected money = (value: number) => formatCurrency(value, this.lang());

  private readonly lot = computed(() => lotById(this.parking.lots(), this.desk.lotId()));
  protected readonly lotName = computed(() => this.lot()?.name ?? '');

  protected readonly sectorOptions = computed(() =>
    (this.lot()?.sectors ?? []).map((sector) => {
      const fk = floorKey(sector.floor);
      return { id: sector.id, name: sector.name, floorKey: fk.key, floorParams: fk.params };
    })
  );

  protected readonly sectorFilterValue = computed(() => String(this.desk.sectorFilter()));

  protected readonly visibleLot = computed(() => {
    const lot = this.lot();
    if (!lot) return null;
    const filter = this.desk.sectorFilter();
    if (filter === 'todos') return lot;
    return { ...lot, sectors: lot.sectors.filter((s) => s.id === filter) };
  });

  protected readonly lotSpots = computed(() => spotsOfLot(this.parking.spots(), this.desk.lotId()));

  protected readonly occupancy = computed(() =>
    occupancyOfLot(this.parking.spots(), this.parking.tickets(), this.desk.lotId())
  );

  /** A vaga selecionada relida da lista — o estado muda sob o drawer aberto. */
  protected readonly current = computed(() => {
    const picked = this.selected();
    return picked ? (this.parking.spots().find((s) => s.id === picked.id) ?? null) : null;
  });

  protected readonly currentState = computed<SpotState | null>(() => {
    const spot = this.current();
    return spot ? effectiveState(spot, this.parking.tickets()) : null;
  });

  protected readonly stateStyle = computed(() => SPOT_STATE_STYLE[this.currentState() ?? 'livre']);

  protected readonly currentFloor = computed(() =>
    floorKey(sectorOf(this.lot(), this.current()?.sectorId ?? -1)?.floor ?? 0)
  );

  protected readonly currentTicket = computed(() => {
    const spot = this.current();
    return spot ? (ticketOnSpot(this.parking.tickets(), spot.id) ?? null) : null;
  });

  protected readonly currentSub = computed(() => {
    const spot = this.current();
    return spot?.subscriberId != null
      ? (subscriberById(this.parking.subscribers(), spot.subscriberId) ?? null)
      : null;
  });

  protected readonly currentCharge = computed(() => {
    const ticket = this.currentTicket();
    if (!ticket) return null;
    return computeCharge({
      rate: rateFor(this.parking.rates(), ticket.lotId, ticket.type),
      entryAt: ticket.entryAt,
      exitAt: null,
      isSubscriber: ticket.subscriberId !== null,
      now: this.clock.now(),
    });
  });

  protected readonly currentEntryAt = computed(() => {
    const ticket = this.currentTicket();
    return ticket ? formatDateTime(ticket.entryAt, this.lang()) : '';
  });

  protected readonly currentStay = computed(() => {
    const ticket = this.currentTicket();
    return ticket ? formatStay(stayMinutes(ticket.entryAt, null, this.clock.now())) : '';
  });

  protected readonly drawerSubtitle = computed(() => {
    const spot = this.current();
    if (!spot) return '';
    const sector = sectorOf(this.lot(), spot.sectorId)?.name ?? '';
    return `${this.transloco.translate('map.sector', { name: sector })} · ${this.transloco.translate(
      `vehicle.${spot.type}`
    )}`;
  });

  protected onSector(value: string) {
    this.desk.setSectorFilter(value === 'todos' ? 'todos' : Number(value));
  }

  protected registerEntryHere(spot: Spot) {
    this.desk.patchDraft({ spotId: spot.id, type: spot.type });
    this.selected.set(null);
    this.router.navigate(['/app/patio']);
  }

  protected goToExit() {
    this.selected.set(null);
    this.router.navigate(['/app/patio']);
  }

  protected release(spot: Spot) {
    this.parking.setSpotState(spot.id, 'livre');
    this.ui.notifySuccess(this.transloco.translate('map.released', { code: spot.code }));
  }

  protected toggleBlock(spot: Spot) {
    const wasBlocked = this.currentState() === 'bloqueada';
    this.parking.toggleBlock(spot.id);
    this.ui.notifySuccess(
      this.transloco.translate(wasBlocked ? 'map.unblocked' : 'map.blocked', { code: spot.code })
    );
  }
}
