import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { BreadcrumbComponent, Crumb } from '@app/components/ui/breadcrumb.component';
import { FormFieldComponent } from '@app/components/ui/form-field.component';
import { OccupancyBarComponent } from '@app/components/pk/occupancy-bar.component';
import { SpotMapComponent } from '@app/components/pk/spot-map.component';
import { SpotLegendComponent } from '@app/components/pk/spot-legend.component';
import { RateTableComponent } from '@app/components/pk/rate-table.component';
import { NotFoundPageComponent } from '@app/pages/app/not-found.component';
import { ParkingService } from '@app/core/services/parking.service';
import { UiService } from '@app/core/services/ui.service';
import { pkImage } from '@app/core/data/mock';
import { countByType, freeByType, isValidPlate, lotBySlug, normalizePlate, occupancyOfLot, spotsOfLot } from '@app/core/data/query';
import { VEHICLE_ICON, VEHICLE_TYPES, floorKey } from '@app/lib/parking';
import { usePlural } from '@app/lib/i18n';
import { setLiteralTitle } from '@app/core/page-title';
import type { VehicleType } from '@app/core/data/types';

@Component({
  selector: 'app-lot-detail-page',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    TranslocoModule,
    IconComponent,
    BreadcrumbComponent,
    FormFieldComponent,
    OccupancyBarComponent,
    SpotMapComponent,
    SpotLegendComponent,
    RateTableComponent,
    NotFoundPageComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!lot()) {
      <app-not-found-page />
    } @else {
      <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8" *transloco="let t">
        <app-breadcrumb [items]="crumbs()" />

        <header class="mt-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div class="min-w-0">
            <h1 class="text-title-sm font-bold text-heading">{{ lot()!.name }}</h1>
            <p class="mt-1.5 flex items-start gap-1.5 text-sm text-muted">
              <app-icon name="map-pin" [size]="16" class="mt-0.5 shrink-0" />
              <span class="min-w-0">{{ lot()!.address }} — {{ lot()!.city }}</span>
            </p>
          </div>
          <div class="flex shrink-0 flex-wrap items-center gap-3 text-sm text-muted">
            <span class="inline-flex items-center gap-1.5">
              <app-icon name="clock" [size]="16" />
              {{ t('lots.hours', { open: lot()!.openTime, close: lot()!.closeTime }) }}
            </span>
            <span class="inline-flex items-center gap-1.5">
              <app-icon name="phone" [size]="16" />
              {{ lot()!.phone }}
            </span>
          </div>
        </header>

        <div class="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
          <div class="min-w-0 space-y-10">
            <!-- Fotos -->
            <section>
              <div class="overflow-hidden rounded-2xl border border-themed">
                <img [src]="mainPhoto()" [alt]="lot()!.name" class="aspect-[16/9] w-full object-cover" />
              </div>
              <div class="mt-3 grid grid-cols-4 gap-3">
                @for (thumb of thumbs(); track thumb.seed; let i = $index) {
                  <button
                    type="button"
                    (click)="photo.set(i)"
                    [attr.aria-label]="t('lotDetail.photo', { n: i + 1 })"
                    [class]="
                      'overflow-hidden rounded-xl border transition ' +
                      (photo() === i ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-themed hover:border-brand-300')
                    "
                  >
                    <img [src]="thumb.url" alt="" loading="lazy" class="aspect-[16/10] w-full object-cover" />
                  </button>
                }
              </div>
            </section>

            <!-- Tarifas -->
            <section>
              <h2 class="text-lg font-semibold text-heading">{{ t('lotDetail.ratesTitle') }}</h2>
              <p class="mt-1 mb-4 text-sm text-muted">{{ t('lotDetail.ratesSubtitle') }}</p>
              <app-rate-table [rates]="lotRates()" />
            </section>

            <!-- Mapa simplificado -->
            <section>
              <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div class="min-w-0">
                  <h2 class="text-lg font-semibold text-heading">{{ t('lotDetail.mapTitle') }}</h2>
                  <p class="mt-1 text-sm text-muted">{{ t('lotDetail.mapSubtitle') }}</p>
                </div>
              </div>
              <div class="mb-4"><app-spot-legend /></div>
              <div class="max-h-[26rem] overflow-y-auto rounded-2xl">
                <app-spot-map [lot]="lot()!" [spots]="lotSpots()" [tickets]="parking.tickets()" [compact]="true" />
              </div>
            </section>
          </div>

          <!-- Coluna lateral -->
          <aside class="min-w-0 space-y-6">
            <div class="surface-card rounded-2xl border p-5 shadow-theme-sm">
              <h2 class="text-sm font-semibold text-heading">{{ t('lots.occupancyNow') }}</h2>
              <p class="mt-2 text-title-sm font-bold text-heading">
                {{ t(pl('lots.freeNow', occupancy().free), { count: occupancy().free }) }}
              </p>
              <div class="mt-3"><app-occupancy-bar [occupancy]="occupancy()" /></div>
              <ul class="mt-4 space-y-2 border-t border-themed pt-4 text-sm">
                @for (item of typeRows(); track item.type) {
                  <li class="flex min-w-0 items-center gap-2 text-muted">
                    <app-icon [name]="item.icon" [size]="15" class="shrink-0 text-brand-500" />
                    <span class="min-w-0 truncate">{{ t('vehicle.' + item.type) }}</span>
                    <span class="ml-auto shrink-0 font-medium text-heading">{{ item.free }}/{{ item.total }}</span>
                  </li>
                }
              </ul>
              <ul class="mt-4 space-y-1.5 border-t border-themed pt-4 text-xs text-muted">
                @for (sector of sectorRows(); track sector.id) {
                  <li class="flex items-center justify-between gap-2">
                    <span class="truncate">{{ t('map.sector', { name: sector.name }) }}</span>
                    <span class="shrink-0">{{ t('map.floor.' + sector.floorKey, sector.floorParams) }}</span>
                  </li>
                }
              </ul>
            </div>

            <div class="surface-card rounded-2xl border p-5 shadow-theme-sm">
              <h2 class="text-sm font-semibold text-heading">{{ t('lotDetail.reserveTitle') }}</h2>
              <p class="mt-1 mb-4 text-xs text-muted">{{ t('lotDetail.reserveSubtitle') }}</p>

              <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
                <app-form-field
                  name="name"
                  [control]="nameCtrl"
                  [label]="t('contact.name')"
                  [errorText]="nameError()"
                />
                <app-form-field
                  name="plate"
                  [control]="plateCtrl"
                  [label]="t('yard.plate')"
                  [maxLength]="7"
                  inputClass="uppercase"
                  [errorText]="plateError()"
                />
                <app-form-field
                  name="type"
                  control-type="select"
                  [control]="typeCtrl"
                  [label]="t('yard.vehicleType')"
                  [errorText]="requiredError()"
                >
                  @for (vt of vehicleTypes; track vt) {
                    <option [value]="vt">{{ t('vehicle.' + vt) }}</option>
                  }
                </app-form-field>
                <div class="grid grid-cols-2 gap-3">
                  <app-form-field
                    name="date"
                    type="date"
                    [control]="dateCtrl"
                    [label]="t('lotDetail.date')"
                    [errorText]="requiredError()"
                  />
                  <app-form-field
                    name="time"
                    type="time"
                    [control]="timeCtrl"
                    [label]="t('lotDetail.time')"
                    [errorText]="requiredError()"
                  />
                </div>
                <button
                  type="submit"
                  class="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  <app-icon name="check-circle" [size]="18" />
                  {{ t('lotDetail.reserveCta') }}
                </button>
                <p class="text-center text-[11px] text-muted">{{ t('lotDetail.reserveNote') }}</p>
              </form>
            </div>

            <div class="rounded-2xl bg-brand-500 p-5 text-white">
              <h2 class="text-sm font-semibold">{{ t('lotDetail.monthlyTitle') }}</h2>
              <p class="mt-1.5 text-xs text-brand-50">{{ t('lotDetail.monthlyDesc') }}</p>
              <a
                routerLink="/planos"
                class="mt-4 flex h-10 items-center justify-center rounded-lg bg-white text-sm font-semibold text-brand-600 transition hover:bg-brand-50"
              >
                {{ t('nav.plans') }}
              </a>
            </div>
          </aside>
        </div>
      </div>
    }
  `,
})
export class LotDetailPageComponent {
  /** Vem do `withComponentInputBinding()` — o `:slug` da rota. */
  readonly slug = input('');

  protected parking = inject(ParkingService);
  private ui = inject(UiService);
  private fb = inject(FormBuilder);
  private transloco = inject(TranslocoService);

  protected pl = usePlural();
  protected readonly vehicleTypes = VEHICLE_TYPES;
  protected readonly photo = signal(0);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    plate: ['', [Validators.required, (c: { value: string }) => (isValidPlate(c.value ?? '') ? null : { plate: true })]],
    type: ['carro' as VehicleType, Validators.required],
    date: ['', Validators.required],
    time: ['', Validators.required],
  });

  protected get nameCtrl() {
    return this.form.controls.name;
  }
  protected get plateCtrl() {
    return this.form.controls.plate;
  }
  protected get typeCtrl() {
    return this.form.controls.type;
  }
  protected get dateCtrl() {
    return this.form.controls.date;
  }
  protected get timeCtrl() {
    return this.form.controls.time;
  }

  protected readonly lot = computed(() => lotBySlug(this.parking.lots(), this.slug()));

  constructor() {
    // Título literal: o nome da unidade vem dos dados, não do dicionário.
    setLiteralTitle(this.lot()?.name ?? '');
  }

  protected readonly lotSpots = computed(() => {
    const lot = this.lot();
    return lot ? spotsOfLot(this.parking.spots(), lot.id) : [];
  });

  protected readonly lotRates = computed(() => {
    const lot = this.lot();
    return lot ? this.parking.rates().filter((r) => r.lotId === lot.id) : [];
  });

  protected readonly occupancy = computed(() => {
    const lot = this.lot()!;
    return occupancyOfLot(this.parking.spots(), this.parking.tickets(), lot.id);
  });

  protected readonly crumbs = computed<Crumb[]>(() => [
    { label: this.transloco.translate('nav.home'), href: '/' },
    { label: this.transloco.translate('nav.lots'), href: '/unidades' },
    { label: this.lot()?.name ?? '' },
  ]);

  protected readonly mainPhoto = computed(() => {
    const lot = this.lot()!;
    return pkImage(lot.seeds[this.photo()] ?? lot.seeds[0], 1200, 675);
  });

  protected readonly thumbs = computed(() =>
    (this.lot()?.seeds ?? []).map((seed) => ({ seed, url: pkImage(seed, 320, 200) }))
  );

  protected readonly typeRows = computed(() => {
    const lot = this.lot()!;
    const free = freeByType(this.parking.spots(), this.parking.tickets(), lot.id);
    const total = countByType(this.parking.spots(), lot.id);
    return VEHICLE_TYPES.filter((vt: VehicleType) => total[vt] > 0).map((vt) => ({
      type: vt,
      icon: VEHICLE_ICON[vt],
      free: free[vt],
      total: total[vt],
    }));
  });

  protected readonly sectorRows = computed(() =>
    (this.lot()?.sectors ?? []).map((sector) => {
      const fk = floorKey(sector.floor);
      return { id: sector.id, name: sector.name, floorKey: fk.key, floorParams: fk.params };
    })
  );

  protected nameError() {
    const c = this.nameCtrl;
    if (c.hasError('required')) return this.transloco.translate('validation.required');
    if (c.hasError('minlength')) return this.transloco.translate(this.pl('validation.min', 3), { count: 3 });
    return '';
  }

  protected plateError() {
    const c = this.plateCtrl;
    if (c.hasError('required')) return this.transloco.translate('validation.required');
    if (c.hasError('plate')) return this.transloco.translate('yard.errors.invalidPlate');
    return '';
  }

  protected requiredError() {
    return this.transloco.translate('validation.required');
  }

  protected submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const plate = normalizePlate(this.form.controls.plate.value);
    this.ui.notifySuccess(this.transloco.translate('lotDetail.reserveSuccess', { plate }));
    this.form.reset({ name: '', plate: '', type: 'carro', date: '', time: '' });
  }
}
