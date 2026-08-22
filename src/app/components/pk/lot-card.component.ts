import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { OccupancyBarComponent } from './occupancy-bar.component';
import { pkImage } from '@app/core/data/mock';
import { freeByType, occupancyOfLot } from '@app/core/data/query';
import { VEHICLE_ICON, VEHICLE_TYPES } from '@app/lib/parking';
import { usePlural } from '@app/lib/i18n';
import type { Lot, Spot, Ticket, VehicleType } from '@app/core/data/types';

/** Cartão de unidade do site público, com disponibilidade calculada agora. */
@Component({
  selector: 'app-lot-card',
  standalone: true,
  imports: [RouterLink, TranslocoModule, IconComponent, OccupancyBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="surface-card group flex flex-col overflow-hidden rounded-2xl border shadow-theme-sm transition hover:shadow-theme-lg"
      *transloco="let t"
    >
      <a [routerLink]="['/unidade', lot().slug]" class="relative block aspect-[16/9] overflow-hidden">
        <img
          [src]="cover()"
          [alt]="lot().name"
          loading="lazy"
          class="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <span
          class="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-gray-800 backdrop-blur dark:bg-gray-900/85 dark:text-gray-100"
        >
          <span [class]="'h-2 w-2 rounded-full ' + (occupancy().free > 6 ? 'bg-success-500' : 'bg-warning-500')"></span>
          {{ t(pl('lots.freeNow', occupancy().free), { count: occupancy().free }) }}
        </span>
      </a>

      <div class="flex flex-1 flex-col gap-4 p-5">
        <div class="min-w-0">
          <h3 class="truncate text-lg font-semibold text-heading">
            <a [routerLink]="['/unidade', lot().slug]" class="hover:text-brand-600">{{ lot().name }}</a>
          </h3>
          <p class="mt-1 flex items-start gap-1.5 text-sm text-muted">
            <app-icon name="map-pin" [size]="15" class="mt-0.5 shrink-0" />
            <span class="min-w-0">{{ lot().address }} — {{ lot().city }}</span>
          </p>
          <p class="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <app-icon name="clock" [size]="15" class="shrink-0" />
            {{ lot().openTime }} — {{ lot().closeTime }}
          </p>
        </div>

        <app-occupancy-bar [occupancy]="occupancy()" [showLegend]="false" size="sm" />

        <ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
          @for (row of typeRows(); track row.type) {
            <li class="inline-flex items-center gap-1.5">
              <app-icon [name]="row.icon" [size]="14" class="text-brand-500" />
              {{ t('vehicle.' + row.type) }}: <span class="font-medium text-heading">{{ row.free }}</span>
            </li>
          }
        </ul>

        <a
          [routerLink]="['/unidade', lot().slug]"
          class="mt-auto flex h-10 items-center justify-center gap-2 rounded-lg border border-themed text-sm font-medium text-body transition hover:border-brand-500 hover:text-brand-600"
        >
          {{ t('lots.seeDetails') }}
          <app-icon name="arrow-right" [size]="16" />
        </a>
      </div>
    </article>
  `,
})
export class LotCardComponent {
  readonly lot = input.required<Lot>();
  readonly spots = input<Spot[]>([]);
  readonly tickets = input<Ticket[]>([]);

  protected pl = usePlural();

  protected readonly cover = computed(() => pkImage(this.lot().seeds[0], 800, 450));
  protected readonly occupancy = computed(() => occupancyOfLot(this.spots(), this.tickets(), this.lot().id));

  protected readonly typeRows = computed(() => {
    const free = freeByType(this.spots(), this.tickets(), this.lot().id);
    return VEHICLE_TYPES.filter((type: VehicleType) => free[type] > 0 || type === 'carro').map((type) => ({
      type,
      free: free[type],
      icon: VEHICLE_ICON[type],
    }));
  });
}
