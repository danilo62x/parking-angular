import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { PlateFieldComponent } from '@app/components/pk/plate-field.component';
import { PlateTagComponent } from '@app/components/pk/plate-tag.component';
import { VehicleTagComponent } from '@app/components/pk/vehicle-tag.component';
import { ChargeBreakdownComponent } from '@app/components/pk/charge-breakdown.component';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import { UiService } from '@app/core/services/ui.service';
import { ClockService } from '@app/core/services/clock.service';
import {
  CASH_METHODS,
  computeCharge,
  effectiveState,
  formatStay,
  lotById,
  normalizePlate,
  openTickets,
  rateFor,
  sectorOf,
  spotById,
  spotsOfLot,
  stayMinutes,
  subscriberByPlate,
  subscriberById,
  suggestSpot,
} from '@app/core/data/query';
import { formatCurrency, formatTime } from '@app/lib/format';
import { METHOD_ICON, VEHICLE_ICON, VEHICLE_TYPES } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';
import type { PayMethod, Ticket, VehicleType } from '@app/core/data/types';

@Component({
  selector: 'app-yard-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    IconComponent,
    EmptyStateComponent,
    ModalComponent,
    FilterBarComponent,
    FilterSelectComponent,
    PlateFieldComponent,
    PlateTagComponent,
    VehicleTagComponent,
    ChargeBreakdownComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header
        [title]="t('yard.title')"
        [subtitle]="t('yard.subtitle', { lot: lotName() })"
        [hasAction]="false"
      />

      <div class="grid gap-6 xl:grid-cols-[22rem_1fr]">
        <!-- ---------------- Entrada de veículo ---------------- -->
        <section class="surface-card min-w-0 self-start rounded-2xl border p-5 shadow-theme-sm">
          <header class="mb-5 flex items-center gap-3">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15"
            >
              <app-icon name="log-in" [size]="20" />
            </span>
            <div class="min-w-0">
              <h2 class="text-base font-semibold text-heading">{{ t('yard.entryTitle') }}</h2>
              <p class="text-xs text-muted">{{ t('yard.entrySubtitle') }}</p>
            </div>
          </header>

          <div class="space-y-4">
            <app-plate-field [value]="desk.draft().plate" [error]="entryError()" (valueChange)="onPlate($event)" />

            @if (draftSubscriber(); as sub) {
              <div
                class="flex items-start gap-2 rounded-lg bg-blue-light-50 px-3 py-2.5 text-xs text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500"
              >
                <app-icon name="ticket" [size]="16" class="mt-0.5 shrink-0" />
                <span>{{ t('yard.subscriberFound', { name: sub.name }) }}</span>
              </div>
            }

            <div>
              <span class="mb-2 block text-sm font-medium text-heading">{{ t('yard.vehicleType') }}</span>
              <div class="grid grid-cols-4 gap-2">
                @for (vt of vehicleTypes; track vt) {
                  <button
                    type="button"
                    (click)="desk.patchDraft({ type: vt, spotId: null })"
                    [title]="t('vehicle.' + vt)"
                    [class]="
                      'flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-[11px] font-medium transition ' +
                      (desk.draft().type === vt
                        ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
                        : 'border-themed text-muted hover:border-brand-300')
                    "
                  >
                    <app-icon [name]="vehicleIcon(vt)" [size]="18" />
                    <span class="w-full truncate text-center">{{ t('vehicle.' + vt) }}</span>
                  </button>
                }
              </div>
            </div>

            <div>
              <label for="spot" class="mb-2 block text-sm font-medium text-heading">{{ t('yard.spot') }}</label>
              <select
                id="spot"
                [ngModel]="desk.draft().spotId ?? ''"
                (ngModelChange)="desk.patchDraft({ spotId: $event ? +$event : null })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              >
                <option value="">{{ t('yard.spotAuto') }}</option>
                @for (s of freeSpotOptions(); track s.id) {
                  <option [value]="s.id">{{ s.code }} — {{ t('vehicle.' + s.type) }} · {{ s.sectorName }}</option>
                }
              </select>

              @if (chosenSpot(); as spot) {
                <div
                  class="mt-2 flex items-center gap-2 rounded-lg bg-success-50 px-3 py-2.5 text-xs text-success-700 dark:bg-success-500/15 dark:text-success-500"
                >
                  <app-icon name="check-circle" [size]="16" class="shrink-0" />
                  <span class="min-w-0">
                    {{
                      desk.draft().spotId
                        ? t('yard.spotChosen', { spot: spot.code })
                        : t('yard.spotSuggested', { spot: spot.code, sector: chosenSpotSector() })
                    }}
                  </span>
                </div>
              } @else {
                <div
                  class="mt-2 flex items-center gap-2 rounded-lg bg-error-50 px-3 py-2.5 text-xs text-error-600 dark:bg-error-500/15 dark:text-error-500"
                >
                  <app-icon name="alert-triangle" [size]="16" class="shrink-0" />
                  <span class="min-w-0">{{ t('yard.errors.noSpot') }}</span>
                </div>
              }
            </div>

            <div>
              <label for="note" class="mb-2 block text-sm font-medium text-heading">{{ t('yard.note') }}</label>
              <input
                id="note"
                [ngModel]="desk.draft().note"
                (ngModelChange)="desk.patchDraft({ note: $event })"
                [placeholder]="t('yard.notePlaceholder')"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </div>

            <div class="flex gap-2">
              <button
                type="button"
                (click)="handleEnter()"
                [disabled]="!chosenSpot()"
                class="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-500 text-sm font-medium text-white transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <app-icon name="log-in" [size]="18" />
                {{ t('yard.registerEntry') }}
              </button>
              <button
                type="button"
                (click)="clearDraft()"
                class="flex h-11 items-center justify-center rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:text-heading"
              >
                {{ t('common.clear') }}
              </button>
            </div>
          </div>
        </section>

        <!-- ---------------- Quem está dentro ---------------- -->
        <section class="min-w-0">
          <app-filter-bar
            [search]="desk.search()"
            (searchChange)="desk.setSearch($event)"
            [searchPlaceholder]="t('yard.searchPlaceholder')"
          >
            <app-filter-select
              [value]="desk.typeFilter()"
              (valueChange)="desk.setTypeFilter($any($event))"
              [label]="t('yard.vehicleType')"
            >
              <option value="todos">{{ t('common.all') }}</option>
              @for (vt of vehicleTypes; track vt) {
                <option [value]="vt">{{ t('vehicle.' + vt) }}</option>
              }
            </app-filter-select>
            <span filterAction class="text-sm whitespace-nowrap text-muted">
              {{ t(pl('yard.insideCount', rows().length), { count: rows().length }) }}
            </span>
          </app-filter-bar>

          @if (rows().length === 0) {
            <div class="surface-card rounded-2xl border">
              <app-empty-state
                icon="car"
                [title]="t('yard.emptyTitle')"
                [description]="t('yard.emptyDesc')"
                [hasAction]="true"
              >
                <button
                  type="button"
                  (click)="desk.clearFilters()"
                  class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
                >
                  {{ t('common.clearFilters') }}
                </button>
              </app-empty-state>
            </div>
          } @else {
            <div class="surface-card overflow-hidden rounded-2xl border">
              <div class="overflow-x-auto">
                <table class="w-full min-w-[36rem] text-left text-sm">
                  <thead>
                    <tr class="border-b border-themed text-xs text-muted uppercase">
                      <th class="px-3 py-3 font-medium">{{ t('yard.plate') }}</th>
                      <th class="px-3 py-3 font-medium">{{ t('yard.spot') }}</th>
                      <th class="px-3 py-3 font-medium">{{ t('yard.typeShort') }}</th>
                      <th class="hidden px-3 py-3 font-medium 2xl:table-cell">{{ t('yard.entryAt') }}</th>
                      <th class="px-3 py-3 font-medium">{{ t('yard.stay') }}</th>
                      <th class="px-3 py-3 font-medium">{{ t('yard.due') }}</th>
                      <th class="px-3 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of rows(); track row.ticket.id) {
                      <tr class="border-b border-themed last:border-0">
                        <td class="px-3 py-3">
                          <div class="flex flex-wrap items-center gap-2">
                            <app-plate-tag [plate]="row.ticket.plate" size="sm" />
                            @if (row.isSubscriber) {
                              <span
                                class="rounded-full bg-blue-light-50 px-2 py-0.5 text-[11px] font-medium text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500"
                              >
                                {{ t('subscribers.badge') }}
                              </span>
                            }
                          </div>
                        </td>
                        <td class="px-3 py-3 text-body">
                          <span class="font-medium text-heading">{{ row.spotCode }}</span>
                          <span class="block text-xs text-muted">{{ row.sectorName }}</span>
                        </td>
                        <td class="px-3 py-3"><app-vehicle-tag [type]="row.ticket.type" /></td>
                        <td class="hidden px-3 py-3 text-body 2xl:table-cell">{{ row.entryTime }}</td>
                        <td class="px-3 py-3 font-mono text-body">{{ row.stay }}</td>
                        <td class="px-3 py-3 font-medium text-heading">
                          {{ row.free ? t('charge.free') : money(row.due) }}
                        </td>
                        <td class="px-3 py-3">
                          <div class="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              (click)="openMove(row.ticket)"
                              [title]="t('yard.move')"
                              [attr.aria-label]="t('yard.move')"
                              class="flex h-9 w-9 items-center justify-center rounded-lg border border-themed text-muted transition hover:text-brand-600"
                            >
                              <app-icon name="move" [size]="16" />
                            </button>
                            <button
                              type="button"
                              (click)="openExit(row.ticket)"
                              class="flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-medium text-white transition hover:bg-brand-600"
                            >
                              <app-icon name="log-out" [size]="15" />
                              {{ t('yard.exit') }}
                            </button>
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </section>
      </div>

      <!-- ---------------- Modal de saída ---------------- -->
      <app-modal
        [open]="exitTicket() !== null"
        (closed)="exitTicket.set(null)"
        [title]="t('yard.exitTitle')"
        [subtitle]="exitTicket() ? t('yard.exitSubtitle', { spot: exitSpotCode() }) : ''"
        size="lg"
        [hasFooter]="true"
      >
        @if (exitTicket(); as ticket) {
          @if (exitCharge(); as charge) {
            <div class="grid gap-5 sm:grid-cols-2">
              <div class="min-w-0 space-y-3">
                <div class="flex flex-wrap items-center gap-2">
                  <app-plate-tag [plate]="ticket.plate" />
                  <app-vehicle-tag [type]="ticket.type" />
                </div>
                <dl class="space-y-2 text-sm">
                  <div class="flex justify-between gap-3">
                    <dt class="text-muted">{{ t('yard.entryAt') }}</dt>
                    <dd class="text-heading">{{ exitEntryTime() }}</dd>
                  </div>
                  <div class="flex justify-between gap-3">
                    <dt class="text-muted">{{ t('yard.stay') }}</dt>
                    <dd class="font-mono text-heading">{{ exitStay() }}</dd>
                  </div>
                  <div class="flex justify-between gap-3">
                    <dt class="text-muted">{{ t('yard.spot') }}</dt>
                    <dd class="text-heading">{{ exitSpotCode() || '—' }}</dd>
                  </div>
                </dl>

                <div>
                  <span class="mb-2 block text-sm font-medium text-heading">{{ t('yard.method') }}</span>
                  @if (ticket.subscriberId !== null) {
                    <p
                      class="rounded-lg bg-blue-light-50 px-3 py-2.5 text-xs text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500"
                    >
                      {{ t('yard.methodSubscriber') }}
                    </p>
                  } @else {
                    <div class="grid grid-cols-2 gap-2">
                      @for (m of cashMethods; track m) {
                        <button
                          type="button"
                          (click)="method.set(m)"
                          [class]="
                            'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ' +
                            (method() === m
                              ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
                              : 'border-themed text-muted hover:border-brand-300')
                          "
                        >
                          <app-icon [name]="methodIcon(m)" [size]="15" />
                          <span class="truncate">{{ t('payMethod.' + m) }}</span>
                        </button>
                      }
                    </div>
                  }
                </div>
              </div>

              <div class="min-w-0">
                <app-charge-breakdown [charge]="charge" [rate]="exitRate()" />
              </div>
            </div>
          }
        }

        <ng-container modalFooter>
          <button
            type="button"
            (click)="exitTicket.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="confirmExit()"
            class="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
          >
            <app-icon name="check" [size]="16" />
            {{ t('yard.confirmExit') }}
          </button>
        </ng-container>
      </app-modal>

      <!-- ---------------- Modal de troca de vaga ---------------- -->
      <app-modal
        [open]="moveTarget() !== null"
        (closed)="moveTarget.set(null)"
        [title]="t('yard.moveTitle')"
        [subtitle]="moveTarget() ? t('yard.moveSubtitle', { plate: moveTarget()!.plate }) : ''"
        [hasFooter]="true"
      >
        <label for="move-spot" class="mb-2 block text-sm font-medium text-heading">{{ t('yard.newSpot') }}</label>
        <select
          id="move-spot"
          [ngModel]="moveSpotId()"
          (ngModelChange)="moveSpotId.set($event)"
          class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
        >
          <option value="">{{ t('yard.chooseSpot') }}</option>
          @for (s of freeSpotOptions(); track s.id) {
            <option [value]="s.id">{{ s.code }} — {{ t('vehicle.' + s.type) }} · {{ s.sectorName }}</option>
          }
        </select>
        @if (freeSpotOptions().length === 0) {
          <p class="mt-2 text-xs text-error-500">{{ t('yard.errors.noSpot') }}</p>
        }

        <ng-container modalFooter>
          <button
            type="button"
            (click)="moveTarget.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="confirmMove()"
            [disabled]="moveSpotId() === ''"
            class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-50"
          >
            {{ t('yard.confirmMove') }}
          </button>
        </ng-container>
      </app-modal>
    </div>
  `,
})
export class YardPageComponent {
  protected parking = inject(ParkingService);
  protected desk = inject(DeskService);
  private ui = inject(UiService);
  private clock = inject(ClockService);
  private transloco = inject(TranslocoService);
  private lang = activeLang();

  protected pl = usePlural();
  protected readonly vehicleTypes = VEHICLE_TYPES;
  protected readonly cashMethods = CASH_METHODS;

  protected readonly entryError = signal('');
  protected readonly exitTicket = signal<Ticket | null>(null);
  protected readonly method = signal<PayMethod>('pix');
  protected readonly moveTarget = signal<Ticket | null>(null);
  protected readonly moveSpotId = signal<number | ''>('');

  constructor() {
    usePageTitle('yard.title');
  }

  protected money = (value: number) => formatCurrency(value, this.lang());
  protected vehicleIcon = (type: VehicleType) => VEHICLE_ICON[type];
  protected methodIcon = (method: PayMethod) => METHOD_ICON[method];

  private readonly lot = computed(() => lotById(this.parking.lots(), this.desk.lotId()));
  protected readonly lotName = computed(() => this.lot()?.name ?? '');

  private readonly inside = computed(() =>
    openTickets(this.parking.tickets(), this.desk.lotId()).sort((a, b) => b.entryAt.localeCompare(a.entryAt))
  );

  /** A vaga sugerida é sempre recalculada: livre, compatível e mais próxima. */
  private readonly suggestion = computed(() =>
    suggestSpot(this.parking.spots(), this.parking.tickets(), this.desk.lotId(), this.desk.draft().type, this.lot())
  );

  protected readonly chosenSpot = computed(() => {
    const spotId = this.desk.draft().spotId;
    return spotId ? (spotById(this.parking.spots(), spotId) ?? null) : this.suggestion();
  });

  protected readonly chosenSpotSector = computed(() => {
    const spot = this.chosenSpot();
    return spot ? (sectorOf(this.lot(), spot.sectorId)?.name ?? '') : '';
  });

  protected readonly draftSubscriber = computed(() => {
    const plate = this.desk.draft().plate;
    return plate.length >= 7 ? (subscriberByPlate(this.parking.subscribers(), plate) ?? null) : null;
  });

  protected readonly freeSpotOptions = computed(() => {
    const lot = this.lot();
    const tickets = this.parking.tickets();
    return spotsOfLot(this.parking.spots(), this.desk.lotId())
      .filter((s) => effectiveState(s, tickets) === 'livre')
      .map((s) => ({ id: s.id, code: s.code, type: s.type, sectorName: sectorOf(lot, s.sectorId)?.name ?? '' }));
  });

  protected readonly rows = computed(() => {
    const q = normalizePlate(this.desk.search());
    const typeFilter = this.desk.typeFilter();
    const now = this.clock.now();
    const lang = this.lang();
    const lot = this.lot();
    const spots = this.parking.spots();
    const subs = this.parking.subscribers();
    const rates = this.parking.rates();

    return this.inside()
      .filter((ticket) => {
        const matchesPlate = !q || normalizePlate(ticket.plate).includes(q);
        const matchesType = typeFilter === 'todos' || ticket.type === typeFilter;
        return matchesPlate && matchesType;
      })
      .map((ticket) => {
        const spot = spotById(spots, ticket.spotId);
        const sub = ticket.subscriberId ? subscriberById(subs, ticket.subscriberId) : undefined;
        const charge = computeCharge({
          rate: rateFor(rates, ticket.lotId, ticket.type),
          entryAt: ticket.entryAt,
          exitAt: null,
          isSubscriber: Boolean(sub),
          now,
        });
        return {
          ticket,
          spotCode: spot?.code ?? '—',
          sectorName: sectorOf(lot, spot?.sectorId ?? -1)?.name ?? '',
          isSubscriber: Boolean(sub),
          entryTime: formatTime(ticket.entryAt, lang),
          stay: formatStay(stayMinutes(ticket.entryAt, null, now)),
          free: charge.subscriber || charge.withinTolerance,
          due: charge.total,
        };
      });
  });

  // ---- Saída ------------------------------------------------------------
  protected readonly exitRate = computed(() => {
    const ticket = this.exitTicket();
    return ticket ? rateFor(this.parking.rates(), ticket.lotId, ticket.type) : undefined;
  });

  protected readonly exitCharge = computed(() => {
    const ticket = this.exitTicket();
    if (!ticket) return null;
    return computeCharge({
      rate: rateFor(this.parking.rates(), ticket.lotId, ticket.type),
      entryAt: ticket.entryAt,
      exitAt: null,
      isSubscriber: ticket.subscriberId !== null,
      now: this.clock.now(),
    });
  });

  protected readonly exitSpotCode = computed(() => {
    const ticket = this.exitTicket();
    return ticket ? (spotById(this.parking.spots(), ticket.spotId)?.code ?? '') : '';
  });

  protected readonly exitEntryTime = computed(() => {
    const ticket = this.exitTicket();
    return ticket ? formatTime(ticket.entryAt, this.lang()) : '';
  });

  protected readonly exitStay = computed(() => {
    const charge = this.exitCharge();
    return charge ? formatStay(charge.minutes) : '';
  });

  protected onPlate(value: string) {
    this.desk.patchDraft({ plate: value });
    this.entryError.set('');
  }

  protected clearDraft() {
    this.desk.resetDraft();
    this.entryError.set('');
  }

  protected handleEnter() {
    this.entryError.set('');
    const draft = this.desk.draft();
    const result = this.parking.enterVehicle({
      lotId: this.desk.lotId(),
      plate: draft.plate,
      type: draft.type,
      spotId: draft.spotId,
      note: draft.note,
    });
    if (!result.ok) {
      const message = this.transloco.translate(`yard.errors.${result.error ?? 'invalidPlate'}`);
      this.entryError.set(message);
      if (result.error === 'noSpot') {
        this.ui.notifyWarning(
          this.transloco.translate('yard.errors.noSpotToast', {
            type: this.transloco.translate(`vehicle.${draft.type}`),
          })
        );
      } else {
        this.ui.notifyError(message);
      }
      return;
    }
    this.ui.notifySuccess(
      this.transloco.translate('yard.entrySuccess', { plate: result.ticket!.plate, spot: result.spot!.code })
    );
    this.desk.resetDraft();
  }

  protected openExit(ticket: Ticket) {
    this.exitTicket.set(ticket);
    this.method.set(ticket.subscriberId !== null ? 'mensalista' : 'pix');
  }

  protected confirmExit() {
    const ticket = this.exitTicket();
    if (!ticket) return;
    const result = this.parking.exitVehicle(ticket.id, this.method());
    if (!result.ok) {
      this.ui.notifyError(this.transloco.translate('yard.exitError'));
      return;
    }
    const closed = result.ticket!;
    if (closed.method === 'mensalista') {
      this.ui.notifySuccess(this.transloco.translate('yard.exitSubscriber', { plate: closed.plate }));
    } else {
      this.ui.notifySuccess(
        this.transloco.translate('yard.exitSuccess', { plate: closed.plate, value: this.money(closed.amount ?? 0) })
      );
    }
    this.exitTicket.set(null);
  }

  protected openMove(ticket: Ticket) {
    this.moveTarget.set(ticket);
    this.moveSpotId.set('');
  }

  protected confirmMove() {
    const target = this.moveTarget();
    const spotId = this.moveSpotId();
    if (!target || spotId === '') return;
    const ok = this.parking.moveTicket(target.id, Number(spotId));
    if (!ok) {
      this.ui.notifyError(this.transloco.translate('yard.moveError'));
      return;
    }
    const spot = spotById(this.parking.spots(), Number(spotId));
    this.ui.notifySuccess(
      this.transloco.translate('yard.moveSuccess', { plate: target.plate, spot: spot?.code ?? '' })
    );
    this.moveTarget.set(null);
    this.moveSpotId.set('');
  }
}
