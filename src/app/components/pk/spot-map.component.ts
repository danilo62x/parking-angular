import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { OccupancyBarComponent } from './occupancy-bar.component';
import { effectiveState, occupancyOf, sectorOf } from '@app/core/data/query';
import { SPOT_STATE_STYLE, VEHICLE_ICON, floorKey } from '@app/lib/parking';
import { usePlural } from '@app/lib/i18n';
import type { Lot, Occupancy, Sector, Spot, SpotState, Ticket } from '@app/core/data/types';

interface SectorGroup {
  sector: Sector;
  rows: RenderedSpot[];
  occupancy: Occupancy;
  floorKey: string;
  floorParams: { n: number };
}

interface RenderedSpot {
  spot: Spot;
  state: SpotState;
  chip: string;
  icon: string;
  sectorName: string;
}

/**
 * Mapa de vagas em grade por setor e andar. Cada vaga mostra o estado real
 * (derivado dos tickets abertos) e responde ao clique. A grade rola dentro
 * do próprio contêiner — nunca empurra a página no celular.
 */
@Component({
  selector: 'app-spot-map',
  standalone: true,
  imports: [TranslocoModule, IconComponent, EmptyStateComponent, OccupancyBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-container *transloco="let t">
      @if (groups().length === 0) {
        <app-empty-state icon="grid" [title]="t('map.emptyTitle')" [description]="t('map.emptyDesc')" />
      } @else {
        <div class="space-y-6">
          @for (group of groups(); track group.sector.id) {
            <section class="surface-card rounded-2xl border p-4 sm:p-5">
              <header class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div class="min-w-0">
                  <h3 class="text-base font-semibold text-heading">
                    {{ t('map.sector', { name: group.sector.name }) }}
                  </h3>
                  <p class="text-xs text-muted">
                    {{ t('map.floor.' + group.floorKey, group.floorParams) }} ·
                    {{ t(pl('map.spotsTotal', group.rows.length), { count: group.rows.length }) }}
                  </p>
                </div>
                <div class="w-full sm:w-56">
                  <app-occupancy-bar [occupancy]="group.occupancy" [showLegend]="false" size="sm" />
                  <p class="mt-1.5 text-right text-xs text-muted">
                    {{ t('map.freeOfTotal', { free: group.occupancy.free, total: group.occupancy.total }) }}
                  </p>
                </div>
              </header>

              <div class="-mx-1 overflow-x-auto px-1 pb-1">
                <div [class]="gridClass()" [style.min-width]="compact() ? '280px' : '340px'">
                  @for (row of group.rows; track row.spot.id) {
                    <button
                      type="button"
                      (click)="selected.emit(row.spot)"
                      [disabled]="!interactive()"
                      [title]="
                        row.spot.code +
                        ' · ' +
                        t('spotState.' + row.state) +
                        ' · ' +
                        t('vehicle.' + row.spot.type) +
                        (row.sectorName ? ' · ' + row.sectorName : '')
                      "
                      [class]="
                        'flex flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[11px] font-semibold transition ' +
                        row.chip +
                        (highlight() !== 'todos' && highlight() !== row.state ? ' opacity-30' : '') +
                        (selectedId() === row.spot.id ? ' ring-2 ring-brand-500 ring-offset-1 dark:ring-offset-gray-900' : '') +
                        (interactive() ? ' cursor-pointer' : ' cursor-default')
                      "
                    >
                      <app-icon [name]="row.icon" [size]="compact() ? 13 : 15" [strokeWidth]="2" />
                      <span class="truncate">{{ row.spot.code }}</span>
                    </button>
                  }
                </div>
              </div>
            </section>
          }
        </div>
      }
    </ng-container>
  `,
})
export class SpotMapComponent {
  readonly lot = input.required<Lot>();
  readonly spots = input<Spot[]>([]);
  readonly tickets = input<Ticket[]>([]);
  /** Estado destacado; as demais vagas ficam esmaecidas. */
  readonly highlight = input<SpotState | 'todos'>('todos');
  readonly selectedId = input<number | null>(null);
  /** Sem isto o mapa é só leitura (é assim na página pública da unidade). */
  readonly interactive = input(false);
  /** Versão reduzida usada na página pública da unidade. */
  readonly compact = input(false);

  readonly selected = output<Spot>();

  protected pl = usePlural();

  protected readonly gridClass = computed(
    () =>
      'grid gap-2 ' +
      (this.compact()
        ? 'grid-cols-[repeat(auto-fill,minmax(56px,1fr))]'
        : 'grid-cols-[repeat(auto-fill,minmax(72px,1fr))]')
  );

  protected readonly groups = computed<SectorGroup[]>(() => {
    const lot = this.lot();
    const spots = this.spots();
    const tickets = this.tickets();
    return lot.sectors
      .map((sector) => {
        const rows = spots.filter((s) => s.sectorId === sector.id);
        const fk = floorKey(sector.floor);
        return {
          sector,
          occupancy: occupancyOf(rows, tickets),
          floorKey: fk.key,
          floorParams: fk.params,
          rows: rows.map((spot) => {
            const state = effectiveState(spot, tickets);
            return {
              spot,
              state,
              chip: SPOT_STATE_STYLE[state].chip,
              icon: VEHICLE_ICON[spot.type],
              sectorName: sectorOf(lot, spot.sectorId)?.name ?? '',
            };
          }),
        };
      })
      .filter((group) => group.rows.length > 0);
  });
}
