import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { usePlural } from '@app/lib/i18n';
import type { Occupancy } from '@app/core/data/types';

/**
 * Barra de ocupação. Recebe o resultado de `occupancyOf` — o mesmo que o mapa
 * e os KPIs usam —, nunca um número gravado.
 */
@Component({
  selector: 'app-occupancy-bar',
  standalone: true,
  imports: [TranslocoModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <div [class]="'flex w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800 ' + height()">
        <div class="bg-brand-500" [style.width.%]="pct(occupancy().occupied)" [title]="t('spotState.ocupada')"></div>
        <div
          class="bg-gray-300 dark:bg-gray-600"
          [style.width.%]="pct(occupancy().blocked)"
          [title]="t('map.unavailable')"
        ></div>
        <div class="bg-success-400" [style.width.%]="pct(occupancy().free)" [title]="t('spotState.livre')"></div>
      </div>
      @if (showLegend()) {
        <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2 w-2 rounded-full bg-brand-500"></span>
            {{ t(pl('map.occupiedCount', occupancy().occupied), { count: occupancy().occupied }) }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2 w-2 rounded-full bg-success-400"></span>
            {{ t(pl('map.freeCount', occupancy().free), { count: occupancy().free }) }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2 w-2 rounded-full bg-gray-400"></span>
            {{ t(pl('map.blockedCount', occupancy().blocked), { count: occupancy().blocked }) }}
          </span>
          <span class="ml-auto font-medium text-heading">{{ t('map.percent', { value: occupancy().percent }) }}</span>
        </div>
      }
    </div>
  `,
})
export class OccupancyBarComponent {
  readonly occupancy = input.required<Occupancy>();
  /** Mostra a legenda numérica abaixo da barra. */
  readonly showLegend = input(true);
  readonly size = input<'sm' | 'md'>('md');

  protected pl = usePlural();
  protected readonly height = computed(() => (this.size() === 'sm' ? 'h-1.5' : 'h-2.5'));

  protected pct(n: number) {
    const total = this.occupancy().total;
    return total ? (n / total) * 100 : 0;
  }
}
