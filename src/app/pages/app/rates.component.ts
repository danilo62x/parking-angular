import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { RateTableComponent } from '@app/components/pk/rate-table.component';
import { ChargeBreakdownComponent } from '@app/components/pk/charge-breakdown.component';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import { UiService } from '@app/core/services/ui.service';
import { computeCharge, lotById, rateFor } from '@app/core/data/query';
import { formatCurrency } from '@app/lib/format';
import { VEHICLE_TYPES } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';
import type { Rate, VehicleType } from '@app/core/data/types';

const PRESETS = [10, 45, 90, 240, 600, 1500, 2900];

@Component({
  selector: 'app-rates-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    IconComponent,
    ModalComponent,
    RateTableComponent,
    ChargeBreakdownComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header
        [title]="t('rates.title')"
        [subtitle]="t('rates.subtitle', { lot: lotName() })"
        [hasAction]="false"
      />

      <ng-template #editAction let-rate>
        <button
          type="button"
          (click)="startEdit(rate)"
          class="flex h-9 items-center gap-1.5 rounded-lg border border-themed px-3 text-xs font-medium text-body transition hover:border-brand-500 hover:text-brand-600"
        >
          <app-icon name="edit" [size]="15" />
          {{ t('common.edit') }}
        </button>
      </ng-template>

      <app-rate-table [rates]="lotRates()" [action]="editAction" />

      <section class="mt-6 grid gap-6 lg:grid-cols-2">
        <div class="surface-card min-w-0 rounded-2xl border p-5">
          <h2 class="text-base font-semibold text-heading">{{ t('rates.simulatorTitle') }}</h2>
          <p class="mt-1 mb-5 text-sm text-muted">{{ t('rates.simulatorSubtitle') }}</p>

          <div class="space-y-4">
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('yard.vehicleType') }}</span>
              <select
                [ngModel]="simType()"
                (ngModelChange)="simType.set($event)"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              >
                @for (vt of vehicleTypes; track vt) {
                  <option [value]="vt">{{ t('vehicle.' + vt) }}</option>
                }
              </select>
            </label>

            <div>
              <div class="mb-2 flex items-center justify-between gap-3">
                <span class="text-sm font-medium text-heading">{{ t('rates.stayLabel') }}</span>
                <span class="font-mono text-sm text-brand-600">
                  {{ t(pl('rates.minutes', simMinutes()), { count: simMinutes() }) }}
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="2900"
                step="5"
                [ngModel]="simMinutes()"
                (ngModelChange)="simMinutes.set(+$event)"
                [attr.aria-label]="t('rates.stayLabel')"
                class="w-full"
              />
              <div class="mt-3 flex flex-wrap gap-2">
                @for (p of presets; track p) {
                  <button
                    type="button"
                    (click)="simMinutes.set(p)"
                    [class]="
                      'rounded-full border px-3 py-1 text-xs font-medium transition ' +
                      (simMinutes() === p
                        ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
                        : 'border-themed text-muted hover:text-heading')
                    "
                  >
                    {{ t(pl('rates.minutes', p), { count: p }) }}
                  </button>
                }
              </div>
            </div>
          </div>
        </div>

        <div class="surface-card min-w-0 rounded-2xl border p-5">
          <h2 class="mb-4 text-base font-semibold text-heading">{{ t('charge.title') }}</h2>
          <app-charge-breakdown [charge]="simulation()" [rate]="simRate()" [bare]="true" />
        </div>
      </section>

      <p class="mt-4 text-xs text-muted">{{ t('rates.footnote') }}</p>

      <!-- ---------------- Edição ---------------- -->
      <app-modal
        [open]="editing() !== null"
        (closed)="editing.set(null)"
        [title]="editing() ? t('rates.editTitle', { type: t('vehicle.' + editing()!.type) }) : ''"
        [subtitle]="t('rates.editSubtitle')"
        size="lg"
        [hasFooter]="true"
      >
        @if (editing(); as rate) {
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('rates.firstPeriod') }}</span>
              <div class="relative">
                <input
                  type="number"
                  min="0"
                  step="5"
                  [ngModel]="rate.firstPeriodMin"
                  (ngModelChange)="patch({ firstPeriodMin: +$event })"
                  class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 pr-12 text-sm text-body"
                />
                <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
                  {{ t('common.minShort') }}
                </span>
              </div>
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('rates.firstPrice') }}</span>
              <input
                type="number"
                min="0"
                step="0.5"
                [ngModel]="rate.firstPrice"
                (ngModelChange)="patch({ firstPrice: +$event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('rates.extraPeriod') }}</span>
              <div class="relative">
                <input
                  type="number"
                  min="0"
                  step="5"
                  [ngModel]="rate.extraPeriodMin"
                  (ngModelChange)="patch({ extraPeriodMin: +$event })"
                  class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 pr-12 text-sm text-body"
                />
                <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
                  {{ t('common.minShort') }}
                </span>
              </div>
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('rates.extraPrice') }}</span>
              <input
                type="number"
                min="0"
                step="0.5"
                [ngModel]="rate.extraPrice"
                (ngModelChange)="patch({ extraPrice: +$event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('rates.tolerance') }}</span>
              <div class="relative">
                <input
                  type="number"
                  min="0"
                  step="5"
                  [ngModel]="rate.toleranceMin"
                  (ngModelChange)="patch({ toleranceMin: +$event })"
                  class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 pr-12 text-sm text-body"
                />
                <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
                  {{ t('common.minShort') }}
                </span>
              </div>
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('rates.daily') }}</span>
              <input
                type="number"
                min="0"
                step="1"
                [ngModel]="rate.dailyMax"
                (ngModelChange)="patch({ dailyMax: +$event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('rates.night') }}</span>
              <input
                type="number"
                min="0"
                step="1"
                [ngModel]="rate.nightExtra"
                (ngModelChange)="patch({ nightExtra: +$event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <div class="flex items-end">
              <p class="text-xs text-muted">{{ t('rates.editHint', { value: money(rate.dailyMax) }) }}</p>
            </div>
          </div>
        }

        <ng-container modalFooter>
          <button
            type="button"
            (click)="editing.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="saveRate()"
            class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
          >
            {{ t('common.save') }}
          </button>
        </ng-container>
      </app-modal>
    </div>
  `,
})
export class RatesPageComponent {
  private parking = inject(ParkingService);
  private desk = inject(DeskService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);
  private lang = activeLang();

  protected pl = usePlural();
  protected readonly vehicleTypes = VEHICLE_TYPES;
  protected readonly presets = PRESETS;

  protected readonly editing = signal<Rate | null>(null);
  protected readonly simType = signal<VehicleType>('carro');
  protected readonly simMinutes = signal(90);

  constructor() {
    usePageTitle('rates.title');
  }

  protected money = (value: number) => formatCurrency(value, this.lang());

  protected readonly lotName = computed(() => lotById(this.parking.lots(), this.desk.lotId())?.name ?? '');

  protected readonly lotRates = computed(() => this.parking.rates().filter((r) => r.lotId === this.desk.lotId()));

  protected readonly simRate = computed(() => rateFor(this.parking.rates(), this.desk.lotId(), this.simType()));

  /** A simulação usa exatamente a mesma função da saída de veículo. */
  protected readonly simulation = computed(() => {
    const minutes = this.simMinutes();
    const entry = new Date(Date.now() - minutes * 60000);
    return computeCharge({
      rate: rateFor(this.parking.rates(), this.desk.lotId(), this.simType()),
      entryAt: entry.toISOString(),
      exitAt: new Date().toISOString(),
    });
  });

  protected startEdit(rate: Rate) {
    this.editing.set({ ...rate });
  }

  protected patch(patch: Partial<Rate>) {
    this.editing.update((current) => (current ? { ...current, ...patch } : current));
  }

  protected saveRate() {
    const editing = this.editing();
    if (!editing) return;
    this.parking.updateRate(editing.id, editing);
    this.ui.notifySuccess(
      this.transloco.translate('rates.saved', { type: this.transloco.translate(`vehicle.${editing.type}`) })
    );
    this.editing.set(null);
  }
}
