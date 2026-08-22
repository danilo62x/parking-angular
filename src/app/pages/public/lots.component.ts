import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { OccupancyBarComponent } from '@app/components/pk/occupancy-bar.component';
import { ParkingService } from '@app/core/services/parking.service';
import { pkImage } from '@app/core/data/mock';
import { countByType, freeByType, occupancyOfLot } from '@app/core/data/query';
import { VEHICLE_ICON, VEHICLE_TYPES } from '@app/lib/parking';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';
import type { VehicleType } from '@app/core/data/types';

@Component({
  selector: 'app-lots-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoModule,
    IconComponent,
    EmptyStateComponent,
    FilterBarComponent,
    FilterSelectComponent,
    OccupancyBarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8" *transloco="let t">
      <header class="max-w-2xl">
        <h1 class="text-title-sm font-bold text-heading">{{ t('lots.title') }}</h1>
        <p class="mt-2 text-sm text-muted">{{ t('lots.subtitle') }}</p>
      </header>

      <div class="mt-8">
        <app-filter-bar
          [search]="term()"
          (searchChange)="term.set($event)"
          [searchPlaceholder]="t('lots.searchPlaceholder')"
        >
          <app-filter-select [value]="type()" (valueChange)="type.set($event)" [label]="t('lots.filterType')">
            <option value="todos">{{ t('common.all') }}</option>
            @for (vt of vehicleTypes; track vt) {
              <option [value]="vt">{{ t('vehicle.' + vt) }}</option>
            }
          </app-filter-select>
        </app-filter-bar>
      </div>

      @if (rows().length === 0) {
        <app-empty-state
          icon="map-pin"
          [title]="t('lots.emptyTitle')"
          [description]="t('lots.emptyDesc')"
          [hasAction]="true"
        >
          <button
            type="button"
            (click)="clear()"
            class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
          >
            {{ t('common.clearFilters') }}
          </button>
        </app-empty-state>
      } @else {
        <div class="space-y-5">
          @for (row of rows(); track row.lot.id) {
            <article class="surface-card overflow-hidden rounded-2xl border shadow-theme-sm">
              <div class="grid gap-0 lg:grid-cols-[18rem_1fr]">
                <a [routerLink]="['/unidade', row.lot.slug]" class="relative block h-44 overflow-hidden lg:h-full">
                  <img [src]="row.cover" [alt]="row.lot.name" loading="lazy" class="h-full w-full object-cover" />
                </a>

                <div class="min-w-0 p-5 sm:p-6">
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div class="min-w-0">
                      <h2 class="text-lg font-semibold text-heading">
                        <a [routerLink]="['/unidade', row.lot.slug]" class="hover:text-brand-600">{{ row.lot.name }}</a>
                      </h2>
                      <p class="mt-1 flex items-start gap-1.5 text-sm text-muted">
                        <app-icon name="map-pin" [size]="15" class="mt-0.5 shrink-0" />
                        <span class="min-w-0">{{ row.lot.address }} — {{ row.lot.city }}</span>
                      </p>
                      <p class="mt-1 flex items-center gap-1.5 text-sm text-muted">
                        <app-icon name="clock" [size]="15" class="shrink-0" />
                        {{ t('lots.hours', { open: row.lot.openTime, close: row.lot.closeTime }) }}
                      </p>
                    </div>
                    <span
                      [class]="
                        'inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-semibold ' +
                        (row.occupancy.free > 6
                          ? 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-500'
                          : 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-500')
                      "
                    >
                      <span
                        [class]="'h-2 w-2 rounded-full ' + (row.occupancy.free > 6 ? 'bg-success-500' : 'bg-warning-500')"
                      ></span>
                      {{ t(pl('lots.freeNow', row.occupancy.free), { count: row.occupancy.free }) }}
                    </span>
                  </div>

                  <div class="mt-5 grid gap-4 sm:grid-cols-2">
                    <div class="min-w-0">
                      <p class="mb-2 text-xs font-medium text-muted uppercase">{{ t('lots.occupancyNow') }}</p>
                      <app-occupancy-bar [occupancy]="row.occupancy" />
                    </div>
                    <div class="min-w-0">
                      <p class="mb-2 text-xs font-medium text-muted uppercase">{{ t('lots.byType') }}</p>
                      <ul class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                        @for (item of row.types; track item.type) {
                          <li class="flex min-w-0 items-center gap-1.5 text-muted">
                            <app-icon [name]="item.icon" [size]="14" class="shrink-0 text-brand-500" />
                            <span class="truncate">{{ t('vehicle.' + item.type) }}</span>
                            <span class="ml-auto shrink-0 font-medium text-heading">
                              {{ item.free }}/{{ item.total }}
                            </span>
                          </li>
                        }
                      </ul>
                    </div>
                  </div>

                  <div class="mt-5 flex flex-wrap gap-3">
                    <a
                      [routerLink]="['/unidade', row.lot.slug]"
                      class="flex h-10 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
                    >
                      {{ t('lots.seeDetails') }}
                      <app-icon name="arrow-right" [size]="16" />
                    </a>
                    <a
                      routerLink="/planos"
                      class="flex h-10 items-center rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:border-brand-500 hover:text-brand-600"
                    >
                      {{ t('nav.plans') }}
                    </a>
                  </div>
                </div>
              </div>
            </article>
          }
        </div>
      }
    </div>
  `,
})
export class LotsPageComponent {
  private parking = inject(ParkingService);
  private route = inject(ActivatedRoute);

  protected pl = usePlural();
  protected readonly vehicleTypes = VEHICLE_TYPES;
  protected readonly term = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  protected readonly type = signal<string>('todos');

  constructor() {
    usePageTitle('lots.title');
  }

  protected readonly rows = computed(() => {
    const q = this.term().trim().toLowerCase();
    const type = this.type();
    const spots = this.parking.spots();
    const tickets = this.parking.tickets();
    return this.parking
      .lots()
      .map((lot) => {
        const free = freeByType(spots, tickets, lot.id);
        const total = countByType(spots, lot.id);
        return {
          lot,
          cover: pkImage(lot.seeds[1], 640, 420),
          occupancy: occupancyOfLot(spots, tickets, lot.id),
          free,
          total,
          types: VEHICLE_TYPES.filter((vt: VehicleType) => total[vt] > 0).map((vt) => ({
            type: vt,
            icon: VEHICLE_ICON[vt],
            free: free[vt],
            total: total[vt],
          })),
        };
      })
      .filter((row) => {
        const matchesTerm =
          !q ||
          row.lot.name.toLowerCase().includes(q) ||
          row.lot.city.toLowerCase().includes(q) ||
          row.lot.address.toLowerCase().includes(q);
        const matchesType = type === 'todos' || row.total[type as VehicleType] > 0;
        return matchesTerm && matchesType;
      });
  });

  protected clear() {
    this.term.set('');
    this.type.set('todos');
  }
}
